require('dotenv').config();
const express = require('express');
const cors = require('cors');
const multer = require('multer');
const sharp = require('sharp');
const axios = require('axios');
const path = require('path');
const Database = require('better-sqlite3');

const app = express();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

const GOOGLE_VISION_API_KEY = process.env.GOOGLE_VISION_API_KEY;
const OPENWEATHER_API_KEY = process.env.OPENWEATHER_API_KEY;
const GOOGLE_PLACES_API_KEY = process.env.GOOGLE_PLACES_API_KEY;

// Airport code → [lat, lon] for Hiking Project API
const AIRPORT_COORDS = {
  ATL:[33.6407,-84.4277], LAX:[33.9425,-118.4081], ORD:[41.9742,-87.9073],
  DFW:[32.8998,-97.0403], DEN:[39.8561,-104.6737], JFK:[40.6413,-73.7781],
  SFO:[37.6213,-122.379], SEA:[47.4502,-122.3088], LAS:[36.084,-115.1537],
  MCO:[28.4312,-81.3081], EWR:[40.6895,-74.1745], MIA:[25.7959,-80.287],
  PHX:[33.4373,-112.0078], IAH:[29.9902,-95.3368], BOS:[42.3656,-71.0096],
  MSP:[44.883,-93.2218], DTW:[42.2162,-83.3554], FLL:[26.0726,-80.1527],
  PHL:[39.8729,-75.2437], LGA:[40.7772,-73.8726], BWI:[39.1754,-76.6682],
  DCA:[38.8521,-77.0377], IAD:[38.9531,-77.4565], MDW:[41.7868,-87.7522],
  SLC:[40.7899,-111.9791], SAN:[32.7338,-117.1933], TPA:[27.9755,-82.5332],
  PDX:[45.5898,-122.5951], HNL:[21.3245,-157.9251], STL:[38.7487,-90.37],
  BNA:[36.1245,-86.6782], AUS:[30.1975,-97.6664], CLT:[35.214,-80.9431],
  RDU:[35.8776,-78.7875], SRQ:[27.3954,-82.5544], RSW:[26.5362,-81.7552],
  MSY:[29.9934,-90.258], MEM:[35.0424,-89.9767], JAX:[30.4941,-81.6879],
  SAV:[32.1276,-81.2021], CHS:[32.8986,-80.0405], ORF:[36.8976,-76.0176],
  // International
  LHR:[51.4775,-0.4614], CDG:[49.0097,2.5479], AMS:[52.3086,4.7639],
  FRA:[50.0379,8.5622], MAD:[40.4983,-3.5676], BCN:[41.2971,2.0785],
  FCO:[41.8003,12.2389], DXB:[25.2532,55.3657], SIN:[1.3644,103.9915],
  NRT:[35.7647,140.3864], HKG:[22.308,113.9185], SYD:[-33.9399,151.1753],
  MEL:[-37.6733,144.8433], YYZ:[43.6777,-79.6248], YVR:[49.1967,-123.1815],
  YUL:[45.4697,-73.7407], GRU:[-23.4356,-46.4731], MEX:[19.4363,-99.0721],
  CUN:[21.0365,-86.8771], DEL:[28.5562,77.1],     BOM:[19.0896,72.8656],
  BKK:[13.6811,100.7472], KUL:[2.7456,101.7072],  ICN:[37.4691,126.4505],
  PEK:[40.0799,116.6031], PVG:[31.1434,121.8052], LIS:[38.7813,-9.1359],
  CPH:[55.618,12.6561],   ZRH:[47.4647,8.5492],   VIE:[48.1103,16.5697],
};

// Airport code → city, country for OpenWeather lookup
const AIRPORT_CITIES = {
  ATL:'Atlanta,US', LAX:'Los Angeles,US', ORD:"Chicago,US", DFW:'Dallas,US',
  DEN:'Denver,US', JFK:'New York,US', SFO:'San Francisco,US', SEA:'Seattle,US',
  LAS:'Las Vegas,US', MCO:'Orlando,US', EWR:'Newark,US', MIA:'Miami,US',
  PHX:'Phoenix,US', IAH:'Houston,US', BOS:'Boston,US', MSP:'Minneapolis,US',
  DTW:'Detroit,US', FLL:'Fort Lauderdale,US', PHL:'Philadelphia,US', LGA:'New York,US',
  BWI:'Baltimore,US', DCA:'Washington,US', IAD:'Washington,US', MDW:'Chicago,US',
  SLC:'Salt Lake City,US', SAN:'San Diego,US', TPA:'Tampa,US', PDX:'Portland,US',
  HNL:'Honolulu,US', STL:'Saint Louis,US', BNA:'Nashville,US', AUS:'Austin,US',
  CLT:'Charlotte,US', MCI:'Kansas City,US', RDU:'Raleigh,US', SJC:'San Jose,US',
  SMF:'Sacramento,US', IND:'Indianapolis,US', CMH:'Columbus,US', PIT:'Pittsburgh,US',
  CLE:'Cleveland,US', MKE:'Milwaukee,US', OAK:'Oakland,US', SNA:'Santa Ana,US',
  SRQ:'Sarasota,US', RSW:'Fort Myers,US', PBI:'West Palm Beach,US', JAX:'Jacksonville,US',
  MSY:'New Orleans,US', MEM:'Memphis,US', BHM:'Birmingham,US', ORF:'Norfolk,US',
  RIC:'Richmond,US', GSO:'Greensboro,US', CHS:'Charleston,US', SAV:'Savannah,US',
  // International
  LHR:'London,GB', LGW:'London,GB', CDG:'Paris,FR', AMS:'Amsterdam,NL',
  FRA:'Frankfurt,DE', MAD:'Madrid,ES', BCN:'Barcelona,ES', FCO:'Rome,IT',
  DXB:'Dubai,AE', SIN:'Singapore,SG', NRT:'Tokyo,JP', HKG:'Hong Kong,HK',
  SYD:'Sydney,AU', MEL:'Melbourne,AU', YYZ:'Toronto,CA', YVR:'Vancouver,CA',
  YUL:'Montreal,CA', GRU:'São Paulo,BR', EZE:'Buenos Aires,AR', MEX:'Mexico City,MX',
  CUN:'Cancun,MX', BOG:'Bogota,CO', LIM:'Lima,PE', SCL:'Santiago,CL',
  JNB:'Johannesburg,ZA', CAI:'Cairo,EG', NBO:'Nairobi,KE', MUM:'Mumbai,IN',
  DEL:'New Delhi,IN', BOM:'Mumbai,IN', BKK:'Bangkok,TH', KUL:'Kuala Lumpur,MY',
  ICN:'Seoul,KR', PEK:'Beijing,CN', PVG:'Shanghai,CN', CPH:'Copenhagen,DK',
  ARN:'Stockholm,SE', HEL:'Helsinki,FI', ZRH:'Zurich,CH', VIE:'Vienna,AT',
  BRU:'Brussels,BE', LIS:'Lisbon,PT', OSL:'Oslo,NO', WAW:'Warsaw,PL',
};

async function getWeather(airportCode) {
  const city = AIRPORT_CITIES[airportCode.toUpperCase()];
  if (!city) return null;
  const url = `https://api.openweathermap.org/data/2.5/weather?q=${encodeURIComponent(city)}&appid=${OPENWEATHER_API_KEY}&units=imperial`;
  const resp = await axios.get(url);
  const d = resp.data;
  return {
    city: d.name,
    country: d.sys.country,
    temp_f: Math.round(d.main.temp),
    feels_like_f: Math.round(d.main.feels_like),
    humidity: d.main.humidity,
    condition: d.weather[0].main,
    description: d.weather[0].description,
    icon: d.weather[0].icon,
    wind_mph: Math.round(d.wind.speed),
  };
}

// SQLite setup
const db = new Database(path.join(__dirname, 'boarding_passes.db'));
db.exec(`
  CREATE TABLE IF NOT EXISTS boarding_passes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    scanned_at TEXT NOT NULL,
    passenger_name TEXT,
    first_name TEXT,
    last_name TEXT,
    origin TEXT,
    destination TEXT,
    flight_number TEXT,
    seat TEXT,
    gate TEXT,
    boarding_time TEXT,
    booking_reference TEXT,
    cabin_class TEXT,
    date TEXT,
    raw_text TEXT
  )
`);
const insertPass = db.prepare(`
  INSERT INTO boarding_passes
    (scanned_at, passenger_name, first_name, last_name, origin, destination,
     flight_number, seat, gate, boarding_time, booking_reference, cabin_class, date, raw_text)
  VALUES
    (@scanned_at, @passenger_name, @first_name, @last_name, @origin, @destination,
     @flight_number, @seat, @gate, @boarding_time, @booking_reference, @cabin_class, @date, @raw_text)
`);

// Visited countries table
db.exec(`
  CREATE TABLE IF NOT EXISTS visited_countries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_email TEXT NOT NULL,
    country_code TEXT NOT NULL,
    country_name TEXT NOT NULL,
    visited_at TEXT NOT NULL,
    UNIQUE(user_email, country_code)
  )
`);
const upsertCountry = db.prepare(`
  INSERT OR IGNORE INTO visited_countries (user_email, country_code, country_name, visited_at)
  VALUES (@user_email, @country_code, @country_name, @visited_at)
`);
const deleteCountry = db.prepare(`
  DELETE FROM visited_countries WHERE user_email = @user_email AND country_code = @country_code
`);
const getCountries = db.prepare(`
  SELECT country_code, country_name, visited_at FROM visited_countries WHERE user_email = ?
`);

async function extractTextWithVision(imageBuffer) {
  // Convert to JPEG for consistent encoding before sending to Vision
  const jpeg = await sharp(imageBuffer).rotate().jpeg({ quality: 95 }).toBuffer();
  const base64 = jpeg.toString('base64');

  const response = await axios.post(
    `https://vision.googleapis.com/v1/images:annotate?key=${GOOGLE_VISION_API_KEY}`,
    {
      requests: [{
        image: { content: base64 },
        features: [{ type: 'DOCUMENT_TEXT_DETECTION' }],
      }],
    }
  );

  const result = response.data.responses[0];
  if (result.error) throw new Error(result.error.message);

  const annotation = result.fullTextAnnotation;
  if (!annotation) throw new Error('No text found in image');

  // Build structured JSON from Vision response
  const pages = annotation.pages.map(page => ({
    width: page.width,
    height: page.height,
    blocks: page.blocks.map(block => ({
      block_type: block.blockType,
      text: block.paragraphs
        .map(p => p.words.map(w => w.symbols.map(s => s.text).join('')).join(' '))
        .join('\n'),
    })),
  }));

  // Flatten all text
  const fullText = annotation.text.trim();

  // Parse key fields from the raw text using heuristics common to boarding passes
  const parsed = parseBoardingPassText(fullText);

  return {
    raw_text: fullText,
    ...parsed,
    pages,
  };
}

function parseBoardingPassText(text) {
  const lines = text.split('\n').map(l => l.trim()).filter(Boolean);
  const upper = text.toUpperCase();
  const result = {};

  // Passenger name — usually "LASTNAME/FIRSTNAME" or "FIRSTNAME LASTNAME"
  const nameMatch = text.match(/([A-Z]{2,}\/[A-Z\s]{2,})/);
  if (nameMatch) {
    const parts = nameMatch[1].split('/');
    result.last_name = parts[0].trim();
    result.first_name = (parts[1] || '').trim();
    result.passenger_name = `${result.first_name} ${result.last_name}`.trim();
  }

  // Flight number — e.g. DL1499, AA 123, UA 4521
  const flightMatch = text.match(/\b([A-Z]{2})\s*(\d{1,4})\b/);
  if (flightMatch) result.flight_number = flightMatch[1] + flightMatch[2];

  // Airport codes — 3 uppercase letters (common patterns: FROM → TO)
  const airportMatches = [...upper.matchAll(/\b([A-Z]{3})\b/g)]
    .map(m => m[1])
    .filter(code => code !== 'THE' && code !== 'FOR' && code !== 'AND');
  if (airportMatches.length >= 2) {
    result.origin = airportMatches[0];
    result.destination = airportMatches[1];
  }

  // Seat — e.g. 15A, 31F
  const seatMatch = text.match(/\b(\d{1,2}[A-F])\b/);
  if (seatMatch) result.seat = seatMatch[1];

  // Gate — e.g. Gate B12, GATE 22
  const gateMatch = text.match(/[Gg]ate\s*([A-Z]?\d+)/);
  if (gateMatch) result.gate = gateMatch[1];

  // Boarding time — e.g. 14:30, 2:45 PM
  const boardingMatch = text.match(/\b([01]?\d:[0-5]\d\s*(?:AM|PM)?)/i);
  if (boardingMatch) result.boarding_time = boardingMatch[1].trim();

  // PNR / confirmation code — 6 alphanumeric chars
  const pnrMatch = text.match(/\b([A-Z0-9]{6})\b/);
  if (pnrMatch) result.booking_reference = pnrMatch[1];

  // Class / cabin
  const classMatch = text.match(/\b(FIRST|BUSINESS|ECONOMY|PREMIUM ECONOMY|COACH)\b/i);
  if (classMatch) result.cabin_class = classMatch[1];

  // Date — e.g. 01 DEC, December 1, 01/12/2025
  const dateMatch = text.match(/\b(\d{1,2}\s+(?:JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)[A-Z]*|\d{1,2}\/\d{1,2}\/\d{2,4})\b/i);
  if (dateMatch) result.date = dateMatch[1];

  // Sequence / boarding number
  const seqMatch = text.match(/\b(?:seq|sequence|boarding)[\s#:]*(\d+)\b/i);
  if (seqMatch) result.boarding_sequence = seqMatch[1];

  return result;
}

// POST /api/boarding-pass/scan — upload image, extract with Vision API
app.post('/api/boarding-pass/scan', upload.single('image'), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'Missing required field: image (multipart file)' });
  }
  if (!GOOGLE_VISION_API_KEY) {
    return res.status(500).json({ error: 'GOOGLE_VISION_API_KEY is not configured' });
  }
  try {
    const result = await extractTextWithVision(req.file.buffer);

    if (!result.origin || !result.destination) {
      return res.status(422).json({ error: 'Invalid boarding pass — could not detect origin or destination airport.' });
    }

    insertPass.run({
      scanned_at: new Date().toISOString(),
      passenger_name: result.passenger_name || null,
      first_name: result.first_name || null,
      last_name: result.last_name || null,
      origin: result.origin || null,
      destination: result.destination || null,
      flight_number: result.flight_number || null,
      seat: result.seat || null,
      gate: result.gate || null,
      boarding_time: result.boarding_time || null,
      booking_reference: result.booking_reference || null,
      cabin_class: result.cabin_class || null,
      date: result.date || null,
      raw_text: result.raw_text || null,
    });

    console.log(`[scan] saved — ${result.passenger_name} ${result.origin}→${result.destination}`);
    res.json(result);
  } catch (err) {
    const message = err.response?.data?.error?.message || err.message;
    console.error('[scan] error:', message);
    res.status(422).json({ error: message });
  }
});

// GET /api/weather/:code
app.get('/api/weather/:code', async (req, res) => {
  if (!OPENWEATHER_API_KEY) return res.status(500).json({ error: 'OPENWEATHER_API_KEY not configured' });
  try {
    const weather = await getWeather(req.params.code);
    if (!weather) return res.status(404).json({ error: `Unknown airport code: ${req.params.code}` });
    res.json(weather);
  } catch (err) {
    res.status(502).json({ error: err.response?.data?.message || err.message });
  }
});

// GET /api/trails/:code — Overpass API (github.com/drolbr/Overpass-API)
// Free, open source, no API key required, worldwide coverage
app.get('/api/trails/:code', async (req, res) => {
  const coords = AIRPORT_COORDS[req.params.code.toUpperCase()];
  if (!coords) return res.status(404).json({ error: `Unknown airport code: ${req.params.code}` });
  try {
    const [lat, lon] = coords;
    const query = `
      [out:json][timeout:20];
      (
        relation["route"="hiking"](around:50000,${lat},${lon});
        way["highway"="path"]["name"](around:30000,${lat},${lon});
      );
      out center 10;
    `;
    const OVERPASS_MIRRORS = [
      'https://overpass.kumi.systems/api/interpreter',
      'https://overpass-api.de/api/interpreter',
      'https://overpass.openstreetmap.ru/api/interpreter',
    ];
    let resp;
    for (const mirror of OVERPASS_MIRRORS) {
      try {
        resp = await axios.post(mirror, `data=${encodeURIComponent(query)}`,
          { headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, timeout: 25000 });
        if (resp.data?.elements) break;
      } catch (_) { continue; }
    }
    if (!resp?.data?.elements) throw new Error('All Overpass mirrors failed or returned no data');

    const DIFFICULTY_MAP = {
      easy: 'Easy', moderate: 'Moderate', hard: 'Hard', difficult: 'Hard',
      novice: 'Easy', intermediate: 'Moderate', expert: 'Very Hard',
      T1: 'Easy', T2: 'Easy–Moderate', T3: 'Moderate', T4: 'Hard', T5: 'Very Hard',
    };

    const seen = new Set();
    const trails = (resp.data.elements || [])
      .filter(e => e.tags?.name && !seen.has(e.tags.name) && seen.add(e.tags.name))
      .slice(0, 3)
      .map(e => {
        const t = e.tags;
        const tLat = e.center?.lat || e.lat;
        const tLon = e.center?.lon || e.lon;
        const rawDiff = t.difficulty || t['sac_scale'] || t['mtb:scale'] || '';
        const distanceKm = t.distance || t['osmc:distance'] || null;
        const mapsUrl = tLat && tLon
          ? `https://www.google.com/maps/search/${encodeURIComponent(t.name)}/@${tLat},${tLon},14z`
          : `https://www.google.com/maps/search/${encodeURIComponent(t.name)}`;
        return {
          name: t.name,
          network: t.network || t.operator || null,
          difficulty: DIFFICULTY_MAP[rawDiff] || (rawDiff || null),
          distance_km: distanceKm ? parseFloat(distanceKm).toFixed(1) : null,
          surface: t.surface || null,
          url: mapsUrl,
        };
      });

    res.json({ trails, source: 'Overpass API (github.com/drolbr/Overpass-API)' });
  } catch (err) {
    res.status(502).json({ error: err.response?.data || err.message });
  }
});

// GET /api/restaurants/:code — Google Places API (Indian restaurants near airport)
app.get('/api/restaurants/:code', async (req, res) => {
  if (!GOOGLE_PLACES_API_KEY) return res.status(500).json({ error: 'GOOGLE_PLACES_API_KEY is not configured' });
  const coords = AIRPORT_COORDS[req.params.code.toUpperCase()];
  if (!coords) return res.status(404).json({ error: `Unknown airport code: ${req.params.code}` });
  try {
    const [lat, lon] = coords;
    const resp = await axios.get('https://maps.googleapis.com/maps/api/place/nearbysearch/json', {
      params: {
        location: `${lat},${lon}`,
        radius: 50000,
        type: 'restaurant',
        keyword: 'indian',
        rankby: undefined,
        key: GOOGLE_PLACES_API_KEY,
      },
    });
    if (resp.data.status !== 'OK' && resp.data.status !== 'ZERO_RESULTS') {
      return res.status(502).json({ error: resp.data.error_message || resp.data.status });
    }
    const places = (resp.data.results || []).slice(0, 3).map(p => ({
      name: p.name,
      address: p.vicinity || null,
      rating: p.rating ? p.rating.toFixed(1) : null,
      price: p.price_level != null ? '$'.repeat(p.price_level || 1) : null,
      open_now: p.opening_hours?.open_now ?? null,
      photo: p.photos?.[0]?.photo_reference
        ? `https://maps.googleapis.com/maps/api/place/photo?maxwidth=100&photo_reference=${p.photos[0].photo_reference}&key=${GOOGLE_PLACES_API_KEY}`
        : null,
      maps_url: `https://www.google.com/maps/place/?q=place_id:${p.place_id}`,
    }));
    res.json({ restaurants: places, source: 'Google Places API' });
  } catch (err) {
    res.status(502).json({ error: err.response?.data?.error_message || err.message });
  }
});

// GET /api/attractions/:code — Google Places API (top attractions near airport)
app.get('/api/attractions/:code', async (req, res) => {
  if (!GOOGLE_PLACES_API_KEY) return res.status(500).json({ error: 'GOOGLE_PLACES_API_KEY is not configured' });
  const coords = AIRPORT_COORDS[req.params.code.toUpperCase()];
  if (!coords) return res.status(404).json({ error: `Unknown airport code: ${req.params.code}` });
  try {
    const [lat, lon] = coords;
    const resp = await axios.get('https://maps.googleapis.com/maps/api/place/nearbysearch/json', {
      params: {
        location: `${lat},${lon}`,
        radius: 50000,
        type: 'tourist_attraction',
        rankby: undefined,
        key: GOOGLE_PLACES_API_KEY,
      },
    });
    if (resp.data.status !== 'OK' && resp.data.status !== 'ZERO_RESULTS') {
      return res.status(502).json({ error: resp.data.error_message || resp.data.status });
    }
    const places = (resp.data.results || []).slice(0, 3).map(p => ({
      name: p.name,
      address: p.vicinity || null,
      rating: p.rating ? p.rating.toFixed(1) : null,
      total_ratings: p.user_ratings_total || null,
      maps_url: `https://www.google.com/maps/place/?q=place_id:${p.place_id}`,
    }));
    res.json({ attractions: places });
  } catch (err) {
    res.status(502).json({ error: err.response?.data?.error_message || err.message });
  }
});

// GET /api/countries?email=
app.get('/api/countries', (req, res) => {
  const { email } = req.query;
  if (!email) return res.status(400).json({ error: 'email required' });
  res.json({ countries: getCountries.all(email) });
});

// POST /api/countries — add a visited country
app.post('/api/countries', (req, res) => {
  const { email, country_code, country_name } = req.body;
  if (!email || !country_code || !country_name) return res.status(400).json({ error: 'email, country_code, country_name required' });
  upsertCountry.run({ user_email: email, country_code, country_name, visited_at: new Date().toISOString() });
  res.json({ ok: true });
});

// DELETE /api/countries/:code?email=
app.delete('/api/countries/:code', (req, res) => {
  const { email } = req.query;
  if (!email) return res.status(400).json({ error: 'email required' });
  deleteCountry.run({ user_email: email, country_code: req.params.code });
  res.json({ ok: true });
});

// GET /health
app.get('/health', (req, res) => res.json({ status: 'ok' }));

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => {
  console.log(`Boarding pass API running on port ${PORT}`);
  console.log(`  POST /api/boarding-pass/scan  - upload boarding pass image, returns extracted JSON`);
});
