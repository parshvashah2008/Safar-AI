/**
 * Safar AI - Global Airport & Transit Hub Registry
 * Authoritative mapping of commercial airports, regional feeder gateways, and railheads worldwide.
 */

export const COMMERCIAL_AIRPORTS = {
  // India Major Hubs
  BOM: { code: 'BOM', name: 'Chhatrapati Shivaji Maharaj International Airport', city: 'Mumbai', state: 'Maharashtra', country: 'India', lat: 19.0896, lng: 72.8656 },
  DEL: { code: 'DEL', name: 'Indira Gandhi International Airport', city: 'New Delhi', state: 'Delhi', country: 'India', lat: 28.5562, lng: 77.1000 },
  BLR: { code: 'BLR', name: 'Kempegowda International Airport', city: 'Bengaluru', state: 'Karnataka', country: 'India', lat: 13.1986, lng: 77.7066 },
  MAA: { code: 'MAA', name: 'Chennai International Airport', city: 'Chennai', state: 'Tamil Nadu', country: 'India', lat: 12.9941, lng: 80.1709 },
  HYD: { code: 'HYD', name: 'Rajiv Gandhi International Airport', city: 'Hyderabad', state: 'Telangana', country: 'India', lat: 17.2403, lng: 78.4294 },
  CCU: { code: 'CCU', name: 'Netaji Subhash Chandra Bose International Airport', city: 'Kolkata', state: 'West Bengal', country: 'India', lat: 22.6547, lng: 88.4467 },
  AMD: { code: 'AMD', name: 'Sardar Vallabhbhai Patel International Airport', city: 'Ahmedabad', state: 'Gujarat', country: 'India', lat: 23.0772, lng: 72.6347 },
  GOI: { code: 'GOI', name: 'Dabolim Airport', city: 'Goa (South)', state: 'Goa', country: 'India', lat: 15.3808, lng: 73.8314 },
  GOX: { code: 'GOX', name: 'Manohar International Airport (Mopa)', city: 'Goa (North)', state: 'Goa', country: 'India', lat: 15.7667, lng: 73.8667 },
  PNQ: { code: 'PNQ', name: 'Pune International Airport', city: 'Pune', state: 'Maharashtra', country: 'India', lat: 18.5822, lng: 73.9197 },

  // Kerala Airports (All 4 international gateways)
  COK: { code: 'COK', name: 'Cochin International Airport (Nedumbassery)', city: 'Kochi', state: 'Kerala', country: 'India', lat: 10.1518, lng: 76.3930, bestFor: ['kochi', 'cochin', 'munnar', 'alleppey', 'alappuzha', 'kumarakom', 'ernakulam', 'kerala', 'kerela'] },
  TRV: { code: 'TRV', name: 'Thiruvananthapuram International Airport', city: 'Thiruvananthapuram (Trivandrum)', state: 'Kerala', country: 'India', lat: 8.4821, lng: 76.9200, bestFor: ['trivandrum', 'thiruvananthapuram', 'kovalam', 'varkala', 'kollam'] },
  CCJ: { code: 'CCJ', name: 'Calicut International Airport (Karippur)', city: 'Kozhikode (Calicut)', state: 'Kerala', country: 'India', lat: 11.1368, lng: 75.9553, bestFor: ['kozhikode', 'calicut', 'wayanad', 'malappuram'] },
  CNN: { code: 'CNN', name: 'Kannur International Airport (Mattannur)', city: 'Kannur', state: 'Kerala', country: 'India', lat: 11.9174, lng: 75.5484, bestFor: ['kannur', 'kasaragod', 'bekal'] },

  // Karnataka Secondary Hubs
  IXE: { code: 'IXE', name: 'Mangaluru International Airport (Bajpe)', city: 'Mangalore', state: 'Karnataka', country: 'India', lat: 12.9613, lng: 74.8900, aliases: ['mangalore', 'mangaluru', 'bajpe', 'udupi'] },
  HBX: { code: 'HBX', name: 'Hubballi Airport', city: 'Hubli', state: 'Karnataka', country: 'India', lat: 15.3617, lng: 75.0849 },
  IXG: { code: 'IXG', name: 'Belagavi Airport', city: 'Belgaum', state: 'Karnataka', country: 'India', lat: 15.8593, lng: 74.6183 },

  // Maharashtra Regional Commercial Hubs
  NAG: { code: 'NAG', name: 'Dr. Babasaheb Ambedkar International Airport', city: 'Nagpur', state: 'Maharashtra', country: 'India', lat: 21.0922, lng: 79.0472, primaryFeederFor: ['akola', 'amravati', 'wardha', 'chandrapur', 'bhandara', 'gondia'] },
  IXU: { code: 'IXU', name: 'Chhatrapati Sambhaji Nagar Airport (Aurangabad)', city: 'Aurangabad', state: 'Maharashtra', country: 'India', lat: 19.8633, lng: 75.3981, secondaryFeederFor: ['akola', 'jalna', 'shegaon'] },
  NDC: { code: 'NDC', name: 'Shri Guru Gobind Singh Ji Airport', city: 'Nanded', state: 'Maharashtra', country: 'India', lat: 19.1834, lng: 77.3190 },
  KLH: { code: 'KLH', name: 'Chhatrapati Rajaram Maharaj Airport', city: 'Kolhapur', state: 'Maharashtra', country: 'India', lat: 16.6644, lng: 74.2892 },

  // Gujarat Commercial Hubs
  BDQ: { code: 'BDQ', name: 'Vadodara Airport', city: 'Vadodara', state: 'Gujarat', country: 'India', lat: 22.3361, lng: 73.2263 },
  STV: { code: 'STV', name: 'Surat International Airport', city: 'Surat', state: 'Gujarat', country: 'India', lat: 21.1141, lng: 72.7419 },
  RAJ: { code: 'RAJ', name: 'Rajkot International Airport (Hirasar)', city: 'Rajkot', state: 'Gujarat', country: 'India', lat: 22.3619, lng: 70.9788 },
  BVP: { code: 'BVP', name: 'Bhavnagar Airport', city: 'Bhavnagar', state: 'Gujarat', country: 'India', lat: 21.7523, lng: 72.1856, primaryFeederFor: ['palitana', 'alang', 'talaja', 'sihor'] },
  JGA: { code: 'JGA', name: 'Jamnagar Airport', city: 'Jamnagar', state: 'Gujarat', country: 'India', lat: 22.4649, lng: 70.0125 },

  // Other India Leisure & Heritage
  JAI: { code: 'JAI', name: 'Jaipur International Airport', city: 'Jaipur', state: 'Rajasthan', country: 'India', lat: 26.8242, lng: 75.8122 },
  UDR: { code: 'UDR', name: 'Maharana Pratap Airport', city: 'Udaipur', state: 'Rajasthan', country: 'India', lat: 24.6177, lng: 73.8961, primaryFeederFor: ['mount abu', 'nathdwara', 'kumbhalgarh', 'ranakpur'] },
  JDH: { code: 'JDH', name: 'Jodhpur Airport', city: 'Jodhpur', state: 'Rajasthan', country: 'India', lat: 26.2511, lng: 73.0485, primaryFeederFor: ['jaisalmer'] },
  IXC: { code: 'IXC', name: 'Shaheed Bhagat Singh International Airport', city: 'Chandigarh', state: 'Punjab / Haryana', country: 'India', lat: 30.6735, lng: 76.7885 },
  SXR: { code: 'SXR', name: 'Sheikh ul-Alam International Airport', city: 'Srinagar', state: 'Jammu and Kashmir', country: 'India', lat: 33.9871, lng: 74.7742 },
  IXL: { code: 'IXL', name: 'Kushok Bakula Rimpochee Airport', city: 'Leh', state: 'Ladakh', country: 'India', lat: 34.1359, lng: 77.5465 },
  VNS: { code: 'VNS', name: 'Lal Bahadur Shastri International Airport', city: 'Varanasi', state: 'Uttar Pradesh', country: 'India', lat: 25.4524, lng: 82.8593 },
  LKO: { code: 'LKO', name: 'Chaudhary Charan Singh International Airport', city: 'Lucknow', state: 'Uttar Pradesh', country: 'India', lat: 26.7606, lng: 80.8893 },

  // International Gateways
  DXB: { code: 'DXB', name: 'Dubai International Airport', city: 'Dubai', country: 'United Arab Emirates', lat: 25.2532, lng: 55.3657 },
  SIN: { code: 'SIN', name: 'Singapore Changi Airport', city: 'Singapore', country: 'Singapore', lat: 1.3644, lng: 103.9915 },
  LHR: { code: 'LHR', name: 'London Heathrow Airport', city: 'London', country: 'United Kingdom', lat: 51.4700, lng: -0.4543 },
  LGW: { code: 'LGW', name: 'London Gatwick Airport', city: 'London', country: 'United Kingdom', lat: 51.1537, lng: -0.1821 },
  CDG: { code: 'CDG', name: 'Paris Charles de Gaulle Airport', city: 'Paris', country: 'France', lat: 49.0097, lng: 2.5479 },
  ZRH: { code: 'ZRH', name: 'Zurich Airport (Kloten)', city: 'Zurich', country: 'Switzerland', lat: 47.4582, lng: 8.5555, bestFor: ['switzerland', 'zurich', 'lucerne', 'interlaken', 'zermatt'] },
  GVA: { code: 'GVA', name: 'Geneva Airport', city: 'Geneva', country: 'Switzerland', lat: 46.2370, lng: 6.1092, bestFor: ['geneva', 'lausanne', 'montreux'] },
  JFK: { code: 'JFK', name: 'John F. Kennedy International Airport', city: 'New York', country: 'United States', lat: 40.6413, lng: -73.7781 },
  EWR: { code: 'EWR', name: 'Newark Liberty International Airport', city: 'New York / Newark', country: 'United States', lat: 40.6895, lng: -74.1745 },
  SFO: { code: 'SFO', name: 'San Francisco International Airport', city: 'San Francisco', country: 'United States', lat: 37.6213, lng: -122.3790 },
  NRT: { code: 'NRT', name: 'Narita International Airport', city: 'Tokyo', country: 'Japan', lat: 35.7720, lng: 140.3929 },
  HND: { code: 'HND', name: 'Tokyo Haneda Airport', city: 'Tokyo', country: 'Japan', lat: 35.5494, lng: 139.7798 },
  KIX: { code: 'KIX', name: 'Kansai International Airport', city: 'Osaka / Kyoto', country: 'Japan', lat: 34.4320, lng: 135.2304 },
  BKK: { code: 'BKK', name: 'Suvarnabhumi Airport', city: 'Bangkok', country: 'Thailand', lat: 13.6900, lng: 100.7501 },
  DPS: { code: 'DPS', name: 'Ngurah Rai International Airport (Denpasar)', city: 'Bali', country: 'Indonesia', lat: -8.7482, lng: 115.1672 },
  SYD: { code: 'SYD', name: 'Sydney Kingsford Smith Airport', city: 'Sydney', country: 'Australia', lat: -33.9399, lng: 151.1753 },
};

/**
 * Non-Airport Cities and their Ground Feeder Hubs
 */
export const NON_AIRPORT_REGISTRY = {
  akola: {
    city: 'Akola',
    state: 'Maharashtra',
    country: 'India',
    reason: 'Akola has only a small, non-commercial civil airstrip (Shivani Aerodrome).',
    nearestAirport: COMMERCIAL_AIRPORTS.NAG,
    distanceKm: 240,
    driveTime: '3h 30m',
    feederMode: 'Express Train / Samruddhi Highway Cab',
    feederTip: 'Take express train from Akola Junction (AK) to Nagpur or highway cab, then fly direct from Nagpur (NAG).',
    railStation: { name: 'Akola Junction', code: 'AK', directExpressConnectivity: true },
  },
  palitana: {
    city: 'Palitana',
    state: 'Gujarat',
    country: 'India',
    reason: 'Palitana is an historic sacred Jain pilgrimage city with no commercial airport.',
    nearestAirport: COMMERCIAL_AIRPORTS.BVP,
    distanceKm: 50,
    driveTime: '1h 10m',
    secondaryAirport: COMMERCIAL_AIRPORTS.AMD,
    secondaryDistanceKm: 215,
    secondaryDriveTime: '3h 45m',
    feederMode: 'Highway Taxi / Express Train',
    feederTip: 'Fly into Bhavnagar (BVP, 50 km) or Ahmedabad (AMD, 215 km) and take highway cab to Taleti Road.',
    railStation: { name: 'Palitana Railway Station', code: 'PIT', directExpressConnectivity: true },
  },
  munnar: {
    city: 'Munnar',
    state: 'Kerala',
    country: 'India',
    reason: 'Munnar is a scenic high-altitude hill resort in the Western Ghats with no airport.',
    nearestAirport: COMMERCIAL_AIRPORTS.COK,
    distanceKm: 110,
    driveTime: '3h 15m',
    feederMode: 'Mountain Highway Cab / KSRTC Bus',
    feederTip: 'Fly into Cochin International (COK) and take a private cab through the Cheeyappara waterfalls route.',
    railStation: { name: 'Aluva Railway Station', code: 'AWY', distanceKm: 108 },
  },
  alleppey: {
    city: 'Alleppey (Alappuzha)',
    state: 'Kerala',
    country: 'India',
    reason: 'Alleppey backwater hub is reached via Cochin International Airport.',
    nearestAirport: COMMERCIAL_AIRPORTS.COK,
    distanceKm: 75,
    driveTime: '1h 45m',
    feederMode: 'Express Highway Cab / Rail',
    feederTip: 'Fly into Cochin International (COK), then 1.5h cab to the Punnamada houseboat jetty.',
    railStation: { name: 'Alappuzha Railway Station', code: 'ALLP', directExpressConnectivity: true },
  },
  zermatt: {
    city: 'Zermatt',
    country: 'Switzerland',
    reason: 'Zermatt is an alpine, car-free village beneath the Matterhorn with no airport.',
    nearestAirport: COMMERCIAL_AIRPORTS.GVA,
    distanceKm: 230,
    driveTime: '2h 45m',
    secondaryAirport: COMMERCIAL_AIRPORTS.ZRH,
    secondaryDistanceKm: 255,
    secondaryDriveTime: '3h 15m',
    feederMode: 'Matterhorn Gotthard Bahn / SBB Glacier Express',
    feederTip: 'Fly into Geneva (GVA) or Zurich (ZRH) and take the Swiss Federal Railways train to Visp/Täsch, then mountain shuttle into Zermatt.',
    railStation: { name: 'Zermatt Bahnhof', code: 'ZMT', directExpressConnectivity: true },
  },
  interlaken: {
    city: 'Interlaken',
    country: 'Switzerland',
    reason: 'Interlaken is located between Lake Thun and Lake Brienz; nearest major international airports are Zurich and Geneva.',
    nearestAirport: COMMERCIAL_AIRPORTS.ZRH,
    distanceKm: 135,
    driveTime: '1h 55m',
    feederMode: 'SBB Swiss Federal Railways / Bernese Oberland Bahn',
    feederTip: 'Direct SBB trains connect Zurich Airport (ZRH) to Interlaken Ost in 2h 05m with one transfer in Bern.',
    railStation: { name: 'Interlaken Ost', code: 'INT', directExpressConnectivity: true },
  },
};

/**
 * Resolve any city, country, or code input into an airport/station profile
 */
export function resolveTransitProfile(query) {
  if (!query || typeof query !== 'string') {
    return {
      cityName: 'Mumbai',
      hasAirport: true,
      airport: COMMERCIAL_AIRPORTS.BOM,
      feederNotice: null,
    };
  }

  const clean = query.trim();
  const lower = clean.toLowerCase();

  // 1. Direct IATA Match
  const upper = clean.toUpperCase();
  if (COMMERCIAL_AIRPORTS[upper]) {
    return {
      cityName: COMMERCIAL_AIRPORTS[upper].city,
      hasAirport: true,
      airport: COMMERCIAL_AIRPORTS[upper],
      feederNotice: null,
    };
  }

  // 2. Kerala Specific Resolution
  if (lower.includes('kerala') || lower.includes('kerela') || lower.includes('gods own country')) {
    return {
      cityName: 'Kerala (Kochi COK & Trivandrum TRV)',
      hasAirport: true,
      airport: COMMERCIAL_AIRPORTS.COK,
      secondaryAirports: [COMMERCIAL_AIRPORTS.TRV, COMMERCIAL_AIRPORTS.CCJ, COMMERCIAL_AIRPORTS.CNN],
      feederNotice: 'Kerala is served by 4 international airports: Cochin (COK) in central Kerala (best for Kochi, Munnar, Alleppey), Trivandrum (TRV) in the south (best for Kovalam, Varkala), Calicut (CCJ), and Kannur (CNN).',
    };
  }

  // 3. Switzerland Resolution
  if (lower.includes('switzerland') || lower.includes('swiss')) {
    return {
      cityName: 'Switzerland (Zurich & Geneva)',
      hasAirport: true,
      airport: COMMERCIAL_AIRPORTS.ZRH,
      secondaryAirports: [COMMERCIAL_AIRPORTS.GVA],
      feederNotice: 'Switzerland is served by Zurich Airport (ZRH) and Geneva Airport (GVA) with seamless SBB train connections across all cantons.',
    };
  }

  // 4. Non-Airport Cities (Akola, Palitana, Munnar, Zermatt, etc.)
  for (const [key, item] of Object.entries(NON_AIRPORT_REGISTRY)) {
    if (lower.includes(key) || key.includes(lower)) {
      return {
        cityName: item.city,
        hasAirport: false,
        nearestAirport: item.nearestAirport,
        airport: item.nearestAirport,
        feederNotice: `✈️ ${item.city} does not have a commercial airport. Showing flights to/from nearest hub: ${item.nearestAirport.name} (${item.nearestAirport.code}) in ${item.nearestAirport.city} (${item.distanceKm} km, ~${item.driveTime} via ${item.feederMode}).`,
        feederTip: item.feederTip,
        railStation: item.railStation,
      };
    }
  }

  // 5. Match by Airport City, Name, or Aliases
  for (const [code, apt] of Object.entries(COMMERCIAL_AIRPORTS)) {
    if (apt.city.toLowerCase() === lower || apt.city.toLowerCase().includes(lower) || lower.includes(apt.city.toLowerCase())) {
      return {
        cityName: apt.city,
        hasAirport: true,
        airport: apt,
        feederNotice: null,
      };
    }
    if (apt.aliases && apt.aliases.some(a => lower.includes(a) || a.includes(lower))) {
      return {
        cityName: apt.city,
        hasAirport: true,
        airport: apt,
        feederNotice: null,
      };
    }
    if (apt.bestFor && apt.bestFor.some(b => lower.includes(b))) {
      return {
        cityName: apt.city,
        hasAirport: true,
        airport: apt,
        feederNotice: null,
      };
    }
  }

  // 6. Generic Fallback: Default to major gateway based on country
  return {
    cityName: clean,
    hasAirport: true,
    airport: COMMERCIAL_AIRPORTS.BOM,
    feederNotice: `Flights routed via nearest major hub (${COMMERCIAL_AIRPORTS.BOM.city} - ${COMMERCIAL_AIRPORTS.BOM.code}).`,
  };
}
