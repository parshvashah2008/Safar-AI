import { NextRequest, NextResponse } from 'next/server';
import { fetchLiveWeather } from '@/lib/services/api-client';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const lat = searchParams.get('lat') || '19.0896';
    const lng = searchParams.get('lng') || '72.8656';
    const city = searchParams.get('city') || 'Destination';

    const weather = await fetchLiveWeather(Number(lat), Number(lng), city);
    return NextResponse.json(weather);
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to fetch live weather' },
      { status: 500 }
    );
  }
}
