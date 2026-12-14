const ships = [
  {
    "tier": 1,
    "name": "Kepler",
    "madeBy": "Toyota",
    "model": "Wayfarer",
    "price": 700,
    "quality": "Excellent reliability",
    "flaw": "Mediocre acceleration",
    "failure": 0.1,
    "speed": 6,
    "autopilot": 0,
    "interior": "Woven cloth and rubber flooring",
    "fuel": 9,
    "handling": 1,
    "upgrade": -5,
    "comfort": -1,
    "cargo": 16,
    "shp": 35,
    "spp": 5
  },
  {
    "tier": 1,
    "name": "Zenith",
    "madeBy": "Hyundai",
    "model": "Relay",
    "price": 640,
    "quality": "Advanced technology for the price",
    "flaw": "Inconsistent reliability",
    "failure": 1.2,
    "speed": 7,
    "autopilot": 1,
    "interior": "Molded composite and mesh",
    "fuel": 9,
    "handling": 1,
    "upgrade": 0,
    "comfort": -1,
    "cargo": 12,
    "shp": 20,
    "spp": 5
  },
  {
    "tier": 1,
    "name": "Comet",
    "madeBy": "Chevrolet",
    "model": "Sparrow",
    "price": 800,
    "quality": "Excellent value",
    "flaw": "Cheap interior materials",
    "failure": 0.7,
    "speed": 7.5,
    "autopilot": 0,
    "interior": "Hollow plastic panels and vinyl",
    "fuel": 10,
    "handling": 1,
    "upgrade": -20,
    "comfort": -1,
    "cargo": 25,
    "shp": 30,
    "spp": 5
  },
  {
    "tier": 1,
    "name": "Sternwagen",
    "madeBy": "Volkswagen",
    "model": "Longstep",
    "price": 760,
    "quality": "Fuel efficiency",
    "flaw": "Frustrating electronic controls",
    "failure": 0.6,
    "speed": 7,
    "autopilot": 1,
    "interior": "Textured polymer and cloth",
    "fuel": 5,
    "handling": 1,
    "upgrade": 5,
    "comfort": -1,
    "cargo": 15,
    "shp": 25,
    "spp": 5
  },
  {
    "tier": 2,
    "name": "Pioneer",
    "madeBy": "Ford",
    "model": "Mule",
    "price": 1100,
    "quality": "Utility and versatility",
    "flaw": "Inconsistent quality across models",
    "failure": 1,
    "speed": 7.25,
    "autopilot": 2,
    "interior": "Washable canvas and modular alloy rails",
    "fuel": 10,
    "handling": 2,
    "upgrade": -15,
    "comfort": 0,
    "cargo": 50,
    "shp": 50,
    "spp": 10
  },
  {
    "tier": 2,
    "name": "Pulsar",
    "madeBy": "BMW",
    "model": "Switchback",
    "price": 1500,
    "quality": "Exceptional handling",
    "flaw": "Expensive optional equipment",
    "failure": 0.5,
    "speed": 9,
    "autopilot": 2,
    "interior": "Brushed alloy and bolstered fabric seats",
    "fuel": 11,
    "handling": 2,
    "upgrade": 35,
    "comfort": 0,
    "cargo": 18,
    "shp": 30,
    "spp": 10
  },
  {
    "tier": 2,
    "name": "Solstice",
    "madeBy": "Mercedes-Benz",
    "model": "Serenade",
    "price": 1700,
    "quality": "Superior passenger comfort",
    "flaw": "Poor reliability",
    "failure": 1.8,
    "speed": 8,
    "autopilot": 2,
    "interior": "Acoustic felt and padded leather",
    "fuel": 12,
    "handling": 2,
    "upgrade": 15,
    "comfort": 0,
    "cargo": 22,
    "shp": 35,
    "spp": 10
  },
  {
    "tier": 3,
    "name": "Redshift",
    "madeBy": "Ferrari",
    "model": "Slipstream",
    "price": 9000,
    "quality": "Exceptional speed",
    "flaw": "Complicated controls",
    "failure": 0.6,
    "speed": 15,
    "autopilot": 1,
    "interior": "Carbon fiber and suede",
    "fuel": 16,
    "handling": 3,
    "upgrade": 25,
    "comfort": 1,
    "cargo": 9,
    "shp": 35,
    "spp": 15
  },
  {
    "tier": 3,
    "name": "Antares",
    "madeBy": "Lamborghini",
    "model": "Hammerhead",
    "price": 10000,
    "quality": "Outstanding engine power",
    "flaw": "Limited cargo capacity",
    "failure": 0.5,
    "speed": 13,
    "autopilot": 1,
    "interior": "Carbon composite and stitched leather",
    "fuel": 18,
    "handling": 3,
    "upgrade": 20,
    "comfort": 1,
    "cargo": 4,
    "shp": 50,
    "spp": 15
  },
  {
    "tier": 3,
    "name": "Sovereign",
    "madeBy": "Rolls-Royce",
    "model": "Regent",
    "price": 13000,
    "quality": "Unmatched luxury and customization",
    "flaw": "Excessive fuel consumption",
    "failure": 0.25,
    "speed": 9,
    "autopilot": 3,
    "interior": "Inlaid hardwood, wool carpet and full-grain leather",
    "fuel": 24,
    "handling": 2,
    "upgrade": -25,
    "comfort": 2,
    "cargo": 32,
    "shp": 45,
    "spp": 20
  }
];
const tiers = ["", "I", "II", "III"];
const autopilotRules = ["", "Basic navigation", "Basic special maneuvers", "Complex special maneuvers"];
const handlingRules = ["", "Disadvantage for Pilot I", "No disadvantage", "Advantage for Pilot I"];

function shipStats(ship) {
  return [
    ["Average cost", ship.price.toLocaleString("en-US") + " Gold"],
    ["SHP", ship.shp],
    ["SPP", ship.spp],
    ["System failure rate", ship.failure + "% per Astrometer"],
    ["Speed", ship.speed + " Astrometers/s"],
    ["Autopilot", ship.autopilot === 0 ? "No autopilot" : "Tier " + tiers[ship.autopilot] + " · " + autopilotRules[ship.autopilot]],
    ["Interior materials", ship.interior],
    ["Fuel consumption", ship.fuel + " Vesperite Liters / 100 Astrometers"],
    ["Handling", "Tier " + tiers[ship.handling] + " · " + handlingRules[ship.handling]],
    ["Upgrade cost modifier", (ship.upgrade > 0 ? "+" : "") + ship.upgrade + "%"],
    ["Comfort", "Tier " + (tiers[ship.comfort] || ship.comfort) + " · " + (ship.comfort > 0 ? "+" : "") + ship.comfort + " Charisma aboard"],
    ["Cargo capacity", ship.cargo + " m³"]
  ];
}

const buttons = document.querySelectorAll("[data-tier]");
const models = document.getElementById("models");
const upgradeInputs = document.querySelectorAll(".upgrades input");
const selectedByModel = new Map();
const namesByModel = new Map();
function romanNumber(number) {
  let result = "";
  for (const [value, symbol] of [[100,"C"],[90,"XC"],[50,"L"],[40,"XL"],[10,"X"],[9,"IX"],[5,"V"],[4,"IV"],[1,"I"]]) {
    while (number >= value) {
      result += symbol;
      number -= value;
    }
  }
  return result;
}

function rollName(model) {
  const pool = shipNames[model];
  const name = pool[Math.floor(Math.random() * pool.length)];
  return name + " " + romanNumber(1 + Math.floor(Math.random() * 20));
}

function exportShip(record) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(record, null, 2)], {type:"application/json"}));
  const link = document.createElement("a");
  link.href = url;
  link.download = record.shipName + ".veh.shp.3mckos.json";
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// GM Engine: put the ship straight into the Travel Simulator (free, no export).
function setTravelShip(side, record) {
  let ships = {};
  try { ships = JSON.parse(localStorage.getItem("kos-travel-ships")) || {}; } catch {}
  ships[side] = side === "crew" ? {record, fresh:true} : {record};
  try { localStorage.setItem("kos-travel-ships", JSON.stringify(ships)); } catch { return; }
  window.kosHost?.show("travel");
}

const hagglerInputs = Array.from(document.querySelectorAll(".haggler input"));
function showUpgrades(ship) {
  if (!selectedByModel.has(ship.model)) selectedByModel.set(ship.model, new Set());
  const selected = selectedByModel.get(ship.model);
  function updateTotal() {
    let total = 0;
    const upgrades = [];
    for (const input of upgradeInputs) {
      const price = Math.round(Number(input.dataset.basePrice) * (100 + ship.upgrade) / 100);
      input.closest("label").querySelector(".price").textContent = price.toLocaleString("en-US") + " Gold";
      input.checked = selected.has(input.value);
      if (input.checked) {
        total += price;
        upgrades.push({name:input.value, price});
      }
    }
    const hagglerTier = Number(hagglerInputs.find(input => input.checked)?.value || 0);
    const subtotal = ship.price + total;
    const purchasePrice = subtotal * (100 - 10 * hagglerTier) / 100;
    const record = () => ({shipName:namesByModel.get(ship.model), ship, upgrades, upgradeTotal:total, subtotal, hagglerTier, total:purchasePrice, currency:"Gold"});
    document.getElementById("buy").onclick = () => exportShip(record());
    document.getElementById("set-crew").onclick = () => setTravelShip("crew", record());
    document.getElementById("set-enemy").onclick = () => setTravelShip("enemy", record());
    document.getElementById("upgrade-total").textContent = total.toLocaleString("en-US") + " Gold";
    document.getElementById("ship-total").textContent = purchasePrice.toLocaleString("en-US") + " Gold";
  }
  for (const input of upgradeInputs) {
    input.onchange = () => {
      if (input.checked) selected.add(input.value);
      else selected.delete(input.value);
      updateTotal();
    };
  }
  for (const input of hagglerInputs) {
    input.onchange = () => {
      if (input.checked) {
        for (const other of hagglerInputs) other.checked = other === input;
      }
      updateTotal();
    };
  }
  updateTotal();
}

function showShip(currentShip) {
  const model = currentShip.model;
  if (!namesByModel.has(model)) namesByModel.set(model, rollName(model));
  const nameOutput = document.getElementById("ship-name");
  nameOutput.textContent = namesByModel.get(model);
  document.getElementById("rename").onclick = () => {
    const name = rollName(model);
    namesByModel.set(model, name);
    nameOutput.textContent = name;
  };
  showUpgrades(currentShip);
  for (const button of models.children) button.setAttribute("aria-pressed", button.dataset.model === currentShip.model);
  document.getElementById("manufacturer-logo").src = "logos/" + currentShip.name.toLowerCase() + ".png";
  for (const field of ["name", "model", "madeBy", "quality", "flaw"]) document.getElementById(field).textContent = currentShip[field];
  const rows = shipStats(currentShip).map(([label, value]) => {
    const row = document.createElement("div");
    const term = document.createElement("dt");
    const detail = document.createElement("dd");
    term.textContent = label;
    detail.textContent = value;
    row.append(term, detail);
    return row;
  });
  document.querySelector("dl").replaceChildren(...rows);
}
function showTier(tier) {
  for (const button of buttons) button.setAttribute("aria-pressed", Number(button.dataset.tier) === tier);
  const choices = ships.filter(ship => ship.tier === tier);
  models.replaceChildren(...choices.map(ship => {
    const button = document.createElement("button");
    button.dataset.model = ship.model;
    const logo = document.createElement("img");
    logo.src = "logos/" + ship.name.toLowerCase() + ".png";
    logo.alt = "";
    logo.width = 36;
    logo.height = 24;
    button.append(logo, ship.name + " " + ship.model);
    button.onclick = () => showShip(ship);
    return button;
  }));
  showShip(choices[0]);
}
for (const button of buttons) button.onclick = () => showTier(Number(button.dataset.tier));
showTier(1);
