import { NextRequest, NextResponse } from 'next/server';
import { fetchFlightTracker } from '@/lib/services/api-client';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const flightNumber = searchParams.get('flightNumber') || searchParams.get('fn') || '6E-5382';
    const statusData = await fetchFlightTracker(flightNumber);
    return NextResponse.json(statusData);
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to track flight status' },
      { status: 500 }
    );
  }
}
