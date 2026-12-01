/**
 * Deterministic generators for three realistic, domain-authentic sample datasets.
 * Includes a small realistic ratio of missing values, duplicates, and outliers
 * to showcase DataLens Studio's auditing & cleaning capabilities immediately.
 */

function createRng(seed) {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function pick(rng, arr) {
  return arr[Math.floor(rng() * arr.length)];
}

function formatDate(year, month, day) {
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function buildSaasDataset() {
  const rng = createRng(20261201);
  const prefixes = ['Nordic', 'Cloud', 'Pulse', 'Vertex', 'Stratos', 'Helios', 'Kinetix', 'Vanguard', 'Cinder', 'Aether', 'Lumen', 'Cobalt', 'Arcadia', 'Polaris', 'Signal', 'Metric'];
  const suffixes = ['Labs', 'Systems', 'Pay', 'Analytics', 'Cloud', 'Flow', 'Health', 'Works', 'Ops', 'HQ', 'Data', 'Stack'];
  const regions = ['North America', 'EMEA', 'APAC', 'LATAM'];
  const plans = [
    { name: 'Starter', baseMrr: 190, seatRange: [2, 9] },
    { name: 'Growth', baseMrr: 780, seatRange: [8, 34] },
    { name: 'Business', baseMrr: 2150, seatRange: [25, 90] },
    { name: 'Enterprise', baseMrr: 5400, seatRange: [70, 260] },
  ];

  const columns = [
    'account_id',
    'company',
    'region',
    'plan',
    'mrr_usd',
    'seats',
    'tenure_months',
    'nps_score',
    'churn_risk',
    'signup_date',
  ];

  const rows = [];
  for (let i = 1; i <= 118; i += 1) {
    const planRoll = rng();
    const plan = planRoll < 0.3 ? plans[0] : planRoll < 0.65 ? plans[1] : planRoll < 0.88 ? plans[2] : plans[3];
    const regionRoll = rng();
    const region = regionRoll < 0.42 ? regions[0] : regionRoll < 0.76 ? regions[1] : regionRoll < 0.91 ? regions[2] : regions[3];

    const seats = Math.round(plan.seatRange[0] + rng() * (plan.seatRange[1] - plan.seatRange[0]));
    const regionMult = region === 'North America' ? 1.12 : region === 'EMEA' ? 1.0 : region === 'APAC' ? 0.92 : 0.84;
    let mrr = Math.round((plan.baseMrr + seats * (18 + rng() * 11)) * regionMult);

    // Inject 2 realistic high-tier outlier enterprise deals
    if (i === 17) mrr = 18400;
    if (i === 74) mrr = 16950;

    const tenure = Math.max(1, Math.round(2 + rng() * 34));
    const npsBase = plan.name === 'Enterprise' ? 58 : plan.name === 'Business' ? 49 : 41;
    let nps = Math.max(-40, Math.min(100, Math.round(npsBase + (rng() - 0.35) * 65)));
    if (i === 23 || i === 59 || i === 91) nps = null;

    const churnRisk = nps !== null && nps < 15 ? 'High' : tenure < 5 && rng() < 0.5 ? 'Medium' : 'Low';
    const month = 1 + (i % 11);
    const day = 1 + Math.floor(rng() * 27);

    rows.push({
      account_id: `ACC-${String(1000 + i)}`,
      company: `${pick(rng, prefixes)} ${pick(rng, suffixes)}`,
      region: i === 44 ? null : region,
      plan: plan.name,
      mrr_usd: i === 66 ? null : mrr,
      seats,
      tenure_months: tenure,
      nps_score: nps,
      churn_risk: churnRisk,
      signup_date: formatDate(2026, month, day),
    });
  }

  // Add 2 realistic duplicate rows for quality audit demonstration
  rows.push({ ...rows[11] });
  rows.push({ ...rows[48] });

  return {
    id: 'saas',
    name: 'SaaS Revenue 2026',
    columns,
    rows,
    defaultChart: { type: 'bar', x: 'plan', y: 'mrr_usd', agg: 'sum' },
  };
}

function buildEcommerceDataset() {
  const rng = createRng(884210);
  const categories = ['Electronics', 'Home & Office', 'Apparel', 'Fitness Gear', 'Audio'];
  const carriers = ['DHL Express', 'UPS Ground', 'FedEx Priority', 'DPD Regional'];
  const regions = ['Western EU', 'Central EU', 'Nordics', 'UK & Ireland'];

  const columns = [
    'order_id',
    'category',
    'carrier',
    'region',
    'order_value',
    'shipping_cost',
    'fulfillment_hrs',
    'returned',
    'order_date',
  ];

  const rows = [];
  for (let i = 1; i <= 99; i += 1) {
    const category = pick(rng, categories);
    const carrier = pick(rng, carriers);
    const region = pick(rng, regions);

    const catBase = {
      Electronics: 420,
      'Home & Office': 240,
      Apparel: 115,
      'Fitness Gear': 185,
      Audio: 295,
    }[category];

    let orderValue = Number((catBase * (0.55 + rng() * 1.15)).toFixed(2));
    if (i === 31) orderValue = 2190.0;

    const shippingCost = Number((7.5 + orderValue * 0.025 + rng() * 9).toFixed(2));
    const carrierSpeed = carrier === 'DHL Express' ? 16 : carrier === 'FedEx Priority' ? 20 : carrier === 'DPD Regional' ? 28 : 34;
    let fulfillmentHrs = Number((carrierSpeed + (rng() - 0.35) * 18).toFixed(1));
    if (i === 52 || i === 80) fulfillmentHrs = null;

    const returned = rng() < (category === 'Apparel' ? 0.22 : 0.08);
    const month = 1 + (i % 10);
    const day = 1 + Math.floor(rng() * 27);

    rows.push({
      order_id: `ORD-${String(5000 + i)}`,
      category,
      carrier: i === 27 ? null : carrier,
      region,
      order_value: orderValue,
      shipping_cost: shippingCost,
      fulfillment_hrs: fulfillmentHrs,
      returned,
      order_date: formatDate(2026, month, day),
    });
  }

  rows.push({ ...rows[14] });

  return {
    id: 'ecommerce',
    name: 'E-Commerce Fulfillment',
    columns,
    rows,
    defaultChart: { type: 'bar', x: 'category', y: 'order_value', agg: 'sum' },
  };
}

function buildTelemetryDataset() {
  const rng = createRng(441905);
  const services = ['auth-api', 'billing-svc', 'search-engine', 'checkout-api', 'analytics-ingest'];
  const regions = ['eu-central-1', 'us-east-1', 'ap-southeast-1'];
  const endpoints = ['/v2/tokens', '/v2/invoices', '/v2/query', '/v2/orders', '/v2/events'];

  const columns = [
    'request_id',
    'service',
    'endpoint',
    'region',
    'status_code',
    'latency_ms',
    'payload_kb',
    'cache_hit',
    'timestamp',
  ];

  const rows = [];
  for (let i = 1; i <= 119; i += 1) {
    const svcIdx = Math.floor(rng() * services.length);
    const service = services[svcIdx];
    const endpoint = endpoints[svcIdx];
    const region = pick(rng, regions);
    const cacheHit = rng() < 0.62;

    const statusRoll = rng();
    const statusCode = statusRoll < 0.86 ? 200 : statusRoll < 0.93 ? 201 : statusRoll < 0.97 ? 429 : 503;

    const payloadKb = Number((4 + rng() * 145).toFixed(1));
    let latency = Number(((cacheHit ? 22 : 78) + payloadKb * 0.68 + rng() * 48).toFixed(1));
    if (statusCode >= 500) latency = Number((latency + 260 + rng() * 190).toFixed(1));
    if (i === 41) latency = 912.4;
    if (i === 77) latency = null;

    const day = 1 + (i % 28);
    rows.push({
      request_id: `REQ-${String(9000 + i)}`,
      service,
      endpoint,
      region,
      status_code: statusCode,
      latency_ms: latency,
      payload_kb: payloadKb,
      cache_hit: cacheHit,
      timestamp: formatDate(2026, 11, day),
    });
  }

  rows.push({ ...rows[6] });

  return {
    id: 'telemetry',
    name: 'API Telemetry Logs',
    columns,
    rows,
    defaultChart: { type: 'scatter', x: 'payload_kb', y: 'latency_ms', agg: 'avg' },
  };
}

export const SAMPLE_DATASETS = {
  saas: buildSaasDataset(),
  ecommerce: buildEcommerceDataset(),
  telemetry: buildTelemetryDataset(),
};
