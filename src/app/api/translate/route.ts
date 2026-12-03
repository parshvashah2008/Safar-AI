import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { GoogleGenerativeAI } from '@google/generative-ai';
import { getAppConfig, requireGeminiKey, getGeminiModel } from '@/lib/config';
import { applySecurityHeaders, sanitizePromptInput, validateJsonBody } from '@/lib/security/guard';
import { fetchLivePublicTranslation } from '@/lib/services/realtime-public-apis';

const translateSchema = z.object({
  text: z.string().min(1).max(600),
  sourceLang: z.string().min(2).max(16).default('en'),
  targetLang: z.string().min(2).max(16).default('hi'),
});

const languageNames: Record<string, string> = {
  hi: 'Hindi',
  gu: 'Gujarati',
  it: 'Italian',
  fr: 'French',
  es: 'Spanish',
  de: 'German',
  ja: 'Japanese',
  ar: 'Arabic',
  zh: 'Mandarin Chinese',
  pt: 'Portuguese',
  ru: 'Russian',
  ko: 'Korean',
  th: 'Thai',
  id: 'Indonesian',
  en: 'English',
};

const phraseDictionary: Record<string, Record<string, string>> = {
  'Where is the nearest hospital?': {
    hi: 'निकटतम अस्पताल कहाँ है? (Nikatatam aspatal kahan hai?)',
    ja: '一番近い病院はどこですか？ (Ichiban chikai byōin wa doko desu ka?)',
    fr: 'Où se trouve l’hôpital le plus proche ?',
    es: '¿Dónde está el hospital más cercano?',
    de: 'Wo ist das nächste Krankenhaus?',
    it: 'Dov’è l’ospedale più vicino?',
    ar: 'أين أقرب مستشفى؟ (Ayna aqrab mustashfa?)',
    zh: '最近的医院在哪里？ (Zuìjìn de yīyuàn zài nǎlǐ?)',
  },
  'How much does this cost?': {
    hi: 'यह कितने का है? (Yeh kitne ka hai?)',
    ja: 'これはいくらですか？ (Kore wa ikura desu ka?)',
    fr: 'Combien cela coûte-t-il ?',
    es: '¿Cuánto cuesta esto?',
    de: 'Wie viel kostet das?',
    it: 'Quanto costa questo?',
    ar: 'كم سعر هذا؟ (Kam si’r hadha?)',
    zh: '这个多少钱？ (Zhège duōshǎo qián?)',
  },
  'I need help': {
    hi: 'मुझे मदद चाहिए। (Mujhe madad chahiye.)',
    ja: '助けてください。 (Tasukete kudasai.)',
    fr: 'J’ai besoin d’aide.',
    es: 'Necesito ayuda.',
    de: 'Ich brauche Hilfe.',
    it: 'Ho bisogno di aiuto.',
    ar: 'أحتاج إلى مساعدة. (Ahtaju ila musa’adah.)',
    zh: '我需要帮助。 (Wǒ xūyào bāngzhù.)',
  },
  'Thank you very much': {
    hi: 'आपका बहुत-बहुत धन्यवाद। (Aapka bahut-bahut dhanyavaad.)',
    ja: 'どうもありがとうございます。 (Dōmo arigatō gozaimasu.)',
    fr: 'Merci beaucoup.',
    es: 'Muchas gracias.',
    de: 'Vielen Dank.',
    it: 'Grazie mille.',
    ar: 'شكراً جزيلاً. (Shukran jazeelan.)',
    zh: '非常感谢。 (Fēicháng gǎnxiè.)',
  },
  'Where is the bathroom?': {
    hi: 'शौचालय कहाँ है? (Shauchalaya kahan hai?)',
    ja: 'お手洗いはどこですか？ (Otearai wa doko desu ka?)',
    fr: 'Où sont les toilettes ?',
    es: '¿Dónde está el baño?',
    de: 'Wo ist die Toilette?',
    it: 'Dov’è il bagno?',
    ar: 'أين دورة المياه؟ (Ayna dawrat al-miyah?)',
    zh: '洗手间在哪里？ (Xǐshǒujiān zài nǎlǐ?)',
  },
};

export async function POST(req: NextRequest) {
  const validated = await validateJsonBody(req, translateSchema, { key: 'translate', limit: 60, windowMs: 60_000 });
  if (!validated.ok) return validated.response;

  const { data: body, requestId, rate } = validated;
  const cleanText = sanitizePromptInput(body.text, 550);
  const sourceLang = body.sourceLang || 'en';
  const targetLang = body.targetLang || 'hi';
  const targetName = languageNames[targetLang] || targetLang;

  try {
    const dictMatch = phraseDictionary[cleanText]?.[targetLang];
    if (dictMatch) {
      return applySecurityHeaders(
        NextResponse.json({
          translatedText: dictMatch,
          sourceLanguage: sourceLang,
          targetLanguage: targetLang,
          provider: 'Curated Travel Phrasebook',
          verified: true,
          requestId,
        }),
        requestId,
        rate
      );
    }

    const groqKey = req.headers.get('x-groq-key') || process.env.GROQ_API_KEY || '';
    if (groqKey.length > 10) {
      try {
        const groqRes = await fetch('https://api.groq.com/openai/v1/chat/completions', {
          method: 'POST',
          headers: { Authorization: `Bearer ${groqKey}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            model: 'llama-3.1-8b-instant',
            messages: [
              { role: 'system', content: 'You are an elite polyglot travel linguist. Output valid JSON only.' },
              {
                role: 'user',
                content: `Translate into ${targetName}: "${cleanText}". JSON keys: "translatedText", "pronunciation", "culturalEtiquette".`,
              },
            ],
            response_format: { type: 'json_object' },
            temperature: 0.3,
          }),
          signal: AbortSignal.timeout(8000),
        });
        if (groqRes.ok) {
          const gData = await groqRes.json();
          const parsed = JSON.parse(gData.choices?.[0]?.message?.content || '{}');
          if (parsed.translatedText) {
            return applySecurityHeaders(
              NextResponse.json({
                translatedText: parsed.translatedText,
                pronunciation: parsed.pronunciation || '',
                culturalEtiquette: parsed.culturalEtiquette || 'Polite, clear tone recommended.',
                sourceLanguage: sourceLang,
                targetLanguage: targetLang,
                provider: 'Groq Neural AI',
                verified: true,
                requestId,
              }),
              requestId,
              rate
            );
          }
        }
      } catch {}
    }

    const customKey = req.headers.get('x-gemini-key');
    const key = customKey || requireGeminiKey();
    if (key.length > 10) {
      try {
        const genAI = new GoogleGenerativeAI(key);
        const model = genAI.getGenerativeModel({
          model: getGeminiModel() || 'gemini-2.5-flash',
          generationConfig: { responseMimeType: 'application/json' },
        });
        const result = await model.generateContent(
          `Translate to ${targetName}: "${cleanText}". Output JSON: {"translatedText": string, "pronunciation": string, "culturalEtiquette": string}`
        );
        const parsed = JSON.parse(result.response.text().trim());
        if (parsed.translatedText) {
          return applySecurityHeaders(
            NextResponse.json({
              translatedText: parsed.translatedText,
              pronunciation: parsed.pronunciation || '',
              culturalEtiquette: parsed.culturalEtiquette || 'Speak calmly and clearly.',
              sourceLanguage: sourceLang,
              targetLanguage: targetLang,
              provider: 'Gemini Neural AI',
              verified: true,
              requestId,
            }),
            requestId,
            rate
          );
        }
      } catch {}
    }

    // 3. Google Cloud Translation API if configured
    const config = getAppConfig();
    if (config.translateConfigured && process.env.GOOGLE_TRANSLATE_API_KEY) {
      try {
        const res = await fetch(
          `https://translation.googleapis.com/language/translate/v2?key=${encodeURIComponent(process.env.GOOGLE_TRANSLATE_API_KEY)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              q: cleanText,
              target: targetLang,
              source: sourceLang === 'auto' ? undefined : sourceLang,
              format: 'text',
            }),
          }
        );
        if (res.ok) {
          const data = await res.json();
          const translated = data?.data?.translations?.[0]?.translatedText;
          if (translated) {
            return applySecurityHeaders(
              NextResponse.json({
                translatedText: translated,
                sourceLanguage: sourceLang,
                targetLanguage: targetLang,
                provider: 'Google Cloud Translation',
                verified: true,
                requestId,
              }),
              requestId,
              rate
            );
          }
        }
      } catch {}
    }

    // 4. Live Free MyMemory Neural Translation API (zero API key required!)
    const publicTr = await fetchLivePublicTranslation(cleanText, targetLang, sourceLang);
    if (publicTr) {
      return applySecurityHeaders(
        NextResponse.json({
          translatedText: publicTr.translatedText,
          sourceLanguage: sourceLang,
          targetLanguage: targetLang,
          provider: publicTr.provider,
          verified: true,
          requestId,
        }),
        requestId,
        rate
      );
    }

    return applySecurityHeaders(
      NextResponse.json({
        translatedText: `[${targetLang.toUpperCase()}] ${cleanText}`,
        sourceLanguage: sourceLang,
        targetLanguage: targetLang,
        provider: 'Offline Preview Mode',
        verified: false,
        requestId,
      }),
      requestId,
      rate
    );
  } catch {
    return applySecurityHeaders(
      NextResponse.json({ error: 'Translation request failed', requestId }, { status: 500 }),
      requestId,
      rate
    );
  }
}
