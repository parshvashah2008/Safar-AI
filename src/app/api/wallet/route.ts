import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getWalletForTrip, getWalletTransactions, fundWallet, updateWalletLimits, computeWalletSpendable } from '@/lib/services/wallet-service';
import {
  applySecurityHeaders,
  checkRateLimit,
  generateRequestId,
  getClientIp,
  sanitizeTextInput,
  validateJsonBody,
} from '@/lib/security/guard';

const walletPostSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('fund'),
    tripId: z.string().min(1).max(120).default('default-trip'),
    amount: z.coerce.number().positive().max(10_000_000),
  }),
  z.object({
    action: z.literal('update_limits'),
    tripId: z.string().min(1).max(120).default('default-trip'),
    limits: z.object({
      daily_limit: z.number().nonnegative().nullable().optional(),
      trip_limit: z.number().nonnegative().nullable().optional(),
      low_balance_threshold: z.number().nonnegative().nullable().optional(),
    }),
  }),
]);

export async function GET(req: NextRequest) {
  const requestId = generateRequestId();
  const limit = 100;
  const rc = checkRateLimit(`wallet-get:${getClientIp(req)}`, limit, 60_000);
  const rateMeta = { limit, remaining: rc.remaining, resetAt: rc.resetAt };
  if (!rc.allowed) {
    return applySecurityHeaders(NextResponse.json({ error: 'Too many requests', requestId }, { status: 429 }), requestId, rateMeta);
  }

  try {
    const { searchParams } = new URL(req.url);
    const tripId = sanitizeTextInput(searchParams.get('tripId') || 'default-trip', 120);

    const wallet = await getWalletForTrip(tripId);
    const transactions = await getWalletTransactions(wallet.id);
    const spendable = computeWalletSpendable(wallet);

    return applySecurityHeaders(
      NextResponse.json({
        wallet,
        spendable,
        transactions,
        requestId,
      }),
      requestId,
      rateMeta
    );
  } catch {
    return applySecurityHeaders(NextResponse.json({ error: 'Internal server error', requestId }, { status: 500 }), requestId, rateMeta);
  }
}

export async function POST(req: NextRequest) {
  const validated = await validateJsonBody(req, walletPostSchema, { key: 'wallet-post', limit: 30, windowMs: 60_000 });
  if (!validated.ok) return validated.response;

  const { data: body, requestId, rate } = validated;
  const tripId = body.tripId || 'default-trip';
  try {
    const wallet = await getWalletForTrip(tripId);

    if (body.action === 'fund') {
      const result = await fundWallet(wallet.id, body.amount, tripId);
      const spendable = computeWalletSpendable(result.wallet);

      return applySecurityHeaders(
        NextResponse.json({
          wallet: result.wallet,
          transaction: result.transaction,
          spendable,
          message: `Successfully allocated ₹${body.amount.toLocaleString('en-IN')} to trip vault.`,
          requestId,
        }),
        requestId,
        rate
      );
    }

    const updated = await updateWalletLimits(tripId, body.limits);
    const spendable = computeWalletSpendable(updated);
    return applySecurityHeaders(
      NextResponse.json({
        wallet: updated,
        spendable,
        message: 'Spending limits updated successfully.',
        requestId,
      }),
      requestId,
      rate
    );
  } catch {
    return applySecurityHeaders(NextResponse.json({ error: 'Internal server error', requestId }, { status: 500 }), requestId, rate);
  }
}
