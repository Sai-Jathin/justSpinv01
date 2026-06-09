const axios = require("axios");
const { createClient } = require("@supabase/supabase-js");

// ---------------- SUPABASE ----------------
const supabase = createClient(
  "https://erylrdmhhlgvblcyuiup.supabase.co",
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImVyeWxyZG1oaGxndmJsY3l1aXVwIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc4MDY2MzA2OSwiZXhwIjoyMDk2MjM5MDY5fQ.dvgK-ZFxu57MZaOvjpP9Ses-Hqx1kGD_S-i-ynfeyoI"
);

// ---------------- GOOGLE PLACES ----------------
const GOOGLE_API_KEY = "AIzaSyD9kjS1DrUVPWb4gi7Blj1vvEIK7oEwf50";


// ---------------- CATEGORY MAP (STRICT) ----------------
const CATEGORY_QUERIES = {
  Pub: "pubs bars nightclubs in Whitefield Bangalore",
  Restaurant: "restaurants in Whitefield Bangalore",
  Park: "parks gardens lakes in Whitefield Bangalore",
  Zany: "go karting paintball adventure gaming Bangalore",
  "Long Drive": "scenic long drive places hills waterfalls near Bangalore"
};

// ---------------- FETCH PLACES ----------------
async function fetchPlaces(query) {
  const url = `https://maps.googleapis.com/maps/api/place/textsearch/json?query=${encodeURIComponent(
    query
  )}&key=${GOOGLE_API_KEY}`;

  const res = await axios.get(url);

  console.log("\n🔍 Query:", query);
  console.log("📦 Results:", res.data.results?.length || 0);

  return res.data.results || [];
}

// ---------------- CATEGORY DETECTION ----------------
function detectCategory(place) {
  const types = place.types || [];

  if (types.includes("park") || types.includes("natural_feature")) return "Park";

  if (types.includes("night_club") || types.includes("bar")) return "Pub";

  if (types.includes("restaurant") || types.includes("meal_takeaway"))
    return "Restaurant";

  if (
    types.includes("amusement_park") ||
    types.includes("tourist_attraction")
  )
    return "Zany";

  return null;
}

// ---------------- HARD TYPE VALIDATION ----------------
function isValidForCategory(place, category) {
  const detected = detectCategory(place);

  if (detected && detected !== category) return false;

  return true;
}

// ---------------- ⭐ EXTRA UPGRADE: STRICT NAME CHECK ----------------
function strictNameCheck(place, category) {
  const name = (place.name || "").toLowerCase();

  // common noise words
  const isRestaurant =
    name.includes("restaurant") ||
    name.includes("dining") ||
    name.includes("eatery");

  const isPub =
    name.includes("pub") ||
    name.includes("bar") ||
    name.includes("brew") ||
    name.includes("lounge");

  const isPark =
    name.includes("park") ||
    name.includes("garden") ||
    name.includes("lake") ||
    name.includes("green");

  const isAdventure =
    name.includes("kart") ||
    name.includes("paintball") ||
    name.includes("escape") ||
    name.includes("adventure");

  // CATEGORY-SPECIFIC RULES
  if (category === "Park") {
    return !isRestaurant && !isPub && !isAdventure;
  }

  if (category === "Restaurant") {
    return !isPark && !isAdventure;
  }

  if (category === "Pub") {
    return !isPark && !isAdventure;
  }

  if (category === "Zany") {
    return !isRestaurant && !isPub && !isPark;
  }

  return true;
}

// ---------------- BUDGET ----------------
function estimateBudget(place) {
  const rating = place.rating || 3;

  if (rating >= 4.5) return 1500;
  if (rating >= 4.0) return 1000;
  if (rating >= 3.5) return 700;
  return 500;
}

// ---------------- TRANSFORM ----------------
function transform(place, category) {
  return {
    name: place.name,
    category,
    city: "Bangalore",
    area: place.formatted_address?.toLowerCase().includes('whitefield') ? 'Whitefield' : 'Bangalore',
    rating: place.rating || null,
    address: place.formatted_address || null,
    latitude: place.geometry?.location?.lat || null,
    longitude: place.geometry?.location?.lng || null,
    source: "google_places",
    source_id: place.place_id,
    budget_for_two: estimateBudget(place),
    map_link: `https://www.google.com/maps/place/?q=place_id:${place.place_id}`,
    photos: place.photos?.slice(0, 6).map(p => p.photo_reference) || []
  };
}

// ---------------- IMPORT DATA (FINAL FIXED PIPELINE) ----------------
async function importData(query, category) {
  if (!CATEGORY_QUERIES[category]) {
    console.log("❌ Invalid category:", category);
    return;
  }

  const places = await fetchPlaces(query);

  if (!places.length) {
    console.log("⚠️ No data for", category);
    return;
  }

  // 🔥 STEP 1: Google type filter
  const typeFiltered = places.filter(p =>
    isValidForCategory(p, category)
  );

  // 🔥 STEP 2: STRICT NAME FILTER (NEW UPGRADE)
  const filtered = typeFiltered.filter(p =>
    strictNameCheck(p, category)
  );

  console.log(
    `🔒 After filtering: ${filtered.length}/${places.length}`
  );

  if (!filtered.length) {
    console.log("⚠️ All results filtered out for", category);
    return;
  }

  const formatted = filtered.map(p => transform(p, category));

  const { error } = await supabase
    .from("justspin")
    .upsert(formatted, {
      onConflict: "source_id"
    });

  if (error) {
    console.log(`❌ Error for ${category}:`, error.message);
  } else {
    console.log(`✅ Inserted ${formatted.length} ${category} places`);
  }
}

// ---------------- RUN ALL CATEGORIES ----------------
async function run() {
  await importData(CATEGORY_QUERIES.Pub, "Pub");
  await importData(CATEGORY_QUERIES.Restaurant, "Restaurant");
  await importData(CATEGORY_QUERIES.Park, "Park");
  await importData(CATEGORY_QUERIES.Zany, "Zany");
  await importData(CATEGORY_QUERIES["Long Drive"], "Long Drive");
}

run();