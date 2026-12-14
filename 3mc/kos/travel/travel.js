import { visibleAt } from "../gm/lore/engine/schema.js";
import { stateAt } from "../gm/lore/engine/history.js";
import { readShip, displayShip, failureChance } from "./vessel.js?v=hubs1";
let vessel = null, failed = false;
const chart = document.querySelector("#chart");
const ship = document.querySelector("#ship");
const course = document.querySelector("#course");
const unitsPerAstrometer = 8;
const dashLength = 3;
course.setAttribute("stroke-dasharray", [dashLength, unitsPerAstrometer - dashLength].join(" "));
const rateInput = document.querySelector("#burn-rate");
const distanceDisplay = document.querySelector("#distance");
const litersDisplay = document.querySelector("#liters");
let burnRate = rateInput.valueAsNumber;
let traveled = 0;
let litersUsed = 0;
const tank = document.querySelector("#tank");
const capacityInput = document.querySelector("#capacity");
const remaining = document.querySelector("#remaining");
const refill = document.querySelector("#refill");
const warning = document.querySelector("#fuel-warning");
let fuel = tank.max;
const fuelKey = "kos-travel-fuel-liters";
const tankKey = "kos-travel-tank";
function setCapacity(capacity) {
  tank.max = capacity;
  tank.low = capacity / 5;
  tank.optimum = capacity;
  capacityInput.value = String(capacity);
  fuel = Math.min(fuel, capacity);
}
function restoreFuel() {
  if (vessel) return;
  try {
    const stored = JSON.parse(localStorage.getItem(tankKey));
    if (Number.isFinite(stored?.capacity) && stored.capacity >= 0.01 &&
        Number.isFinite(stored.fuel) && stored.fuel >= 0 && stored.fuel <= stored.capacity) {
      setCapacity(stored.capacity);
      fuel = stored.fuel;
    } else {
    const saved = localStorage.getItem(fuelKey);
    const value = Number(saved);
    if (saved?.trim() && Number.isFinite(value) && value >= 0 && value <= tank.max) fuel = value;
    }
  } catch { /* Storage can be unavailable in private browsing. */ }
  updateTank();
}
let fuelDirty = false;
function saveFuel() {
  if (!fuelDirty || vessel) return;
  try {
    localStorage.setItem(tankKey, JSON.stringify({capacity:tank.max, fuel}));
    fuelDirty = false;
  } catch { /* Keep the tank usable when storage is unavailable. */ }
}
restoreFuel();
capacityInput.addEventListener("change", () => {
  if (capacityInput.validity.valid) {
    setCapacity(capacityInput.valueAsNumber);
    fuelDirty = true;
    saveFuel();
    updateTank();
  }
  capacityInput.value = String(tank.max);
});
window.addEventListener("pagehide", saveFuel);
window.addEventListener("pageshow", event => { if (event.persisted) restoreFuel(); });
document.addEventListener("visibilitychange", () => { if (document.hidden) saveFuel(); });
window.setInterval(saveFuel, 1000);
function updateTank() {
  tank.value = fuel;
  remaining.textContent = fuel.toFixed(2);
  refill.disabled = fuel >= tank.max;
  const message = fuel === 0 ? "Tank empty. Refill to travel." : fuel <= tank.low ? "Low fuel" : "";
  if (warning.textContent !== message) warning.textContent = message;
}
refill.onclick = () => {
  fuel = tank.max;
  fuelDirty = true;
  saveFuel();
  updateTank();
};
rateInput.addEventListener("input", () => {
  if (rateInput.validity.valid) burnRate = rateInput.valueAsNumber;
});
rateInput.addEventListener("blur", () => { rateInput.value = String(burnRate); });
for (const button of document.querySelectorAll(".stepper button")) {
  button.addEventListener("click", () => {
    const input = button.parentElement.querySelector("input");
    const current = input.validity.valid ? input.valueAsNumber : input === rateInput ? burnRate : tank.max;
    const next = Number((current + Number(button.dataset.delta)).toFixed(10));
    input.value = String(Math.max(Number(input.min), next));
    input.dispatchEvent(new Event("input", {bubbles:true}));
    input.dispatchEvent(new Event("change", {bubbles:true}));
  });
}
function recordTravel(step) {
  if (!step) return;
  const astrometers = step / unitsPerAstrometer;
  traveled += astrometers;
  const spent = Math.min(fuel, astrometers * burnRate / 100);
  litersUsed += spent;
  fuel -= spent;
  if (spent > 0) fuelDirty = true;
  if (fuel < 1e-10) fuel = 0;
  updateTank();
  distanceDisplay.textContent = traveled.toFixed(2);
  litersDisplay.textContent = litersUsed.toFixed(2);
}
const statusLine = document.querySelector("#status");
const toggle = document.querySelector("#toggle");

function element(parent, tag, attrs) {
  const node = document.createElementNS(chart.namespaceURI, tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  parent.append(node);
  return node;
}

// Use a repeatable scatter so the chart stays consistent between visits.
let seed = 419;
function sample() {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed / 4294967296;
}
function drawBelt(label, radius, width, count, labelAngle) {
  const layer = document.querySelector("#belts");
  let grains = "";
  for (let i = 0; i < count; i++) {
    const angle = sample() * 2 * Math.PI;
    const r = radius + (sample() + sample() - 1) * width;
    const x = (r * Math.cos(angle)).toFixed(2);
    const y = (r * Math.sin(angle)).toFixed(2);
    grains += "M" + x + " " + y + "l" + (.4 + sample()).toFixed(2) + " -.5";
  }
  element(layer,"path",{d:grains,stroke:"#707070",fill:"none","stroke-width":.8});
  element(layer,"text",{x:radius*Math.cos(labelAngle),y:radius*Math.sin(labelAngle),
    "text-anchor":"middle","font-size":7,fill:"#aaa"}).textContent = label;
}
const beltRadius = 135;
const beltWidth = 9;
drawBelt("ASTEROID BELT", beltRadius, beltWidth, 850, 2.45);
drawBelt("KUIPER BELT", 245, 10, 1500, -.8);

const names = ["Mercury","Venus","Earth","Mars","Jupiter","Saturn","Uranus","Neptune"];
const sizes = [3,5,9,4,9,8,6,6];
const bodies = names.map((name, i) => {
  const radius = 38 + i * 28;
  const planet = createBody(name, radius, sizes[i], i*2.38+.5);
  planet.track = element(document.querySelector("#tracks"), "circle", {r:radius});
  return planet;
});
const labStation = createBody("Stikrok Lab", beltRadius, 5, -2.1);
bodies.push(labStation);

function createBody(name, radius, size, angle) {
  const anchor = element(document.querySelector("#bodies"), "g", {});
  const node = element(anchor, "g", {
    class:"planet", role:"button", tabindex:0, "aria-label":"Orbit " + name
  });
  element(node, "circle", {r:13, fill:"transparent"});
  if (name === "Earth") {
    element(node,"circle",{id:"earth-intact",r:7,fill:"#000",stroke:"#eee",display:"none"});
    const debris = element(node,"g",{id:"earth-rubble"});
    const shards = ["M-9 -3l4 -3 2 4 -4 2Z","M0 -8l4 1 -2 4Z","M4 -2l5 -1 -1 5 -4 -1Z",
      "M-3 0l4 -2 2 4 -4 2Z","M-7 4l3 -1 1 4Z","M1 6l3 -2 2 4Z"];
    for (const d of shards) element(debris,"path",{d,fill:"#111",stroke:"#eee","stroke-width":.8});
  } else if (name === "Stikrok Lab") {
    element(node,"path",{d:"M0 -5L5 0 0 5 -5 0Z M-9 -2h4v4h-4Z M5 -2h4v4H5Z",fill:"#000",stroke:"#eee"});
  } else {
    element(node,"circle",{r:size,fill:"#000",stroke:"#eee","stroke-width":1});
  }
  if (name === "Saturn") element(node,"ellipse",{rx:13,ry:4,transform:"rotate(-22)",fill:"none",stroke:"#aaaaaa"});
  element(node,"text",{x:size+4,y:-size-2,fill:"#d4d4d4","font-size":10}).textContent = name === "Earth" ? "EARTH RUBBLE" : name.toUpperCase();
  const planet = {name,node:anchor,radius,angle,speed:.28*Math.pow(38/radius,1.4),size};
  node.addEventListener("click", event => {event.stopPropagation(); depart(planet);});
  node.addEventListener("keydown", event => {
    if (event.key === "Enter" || event.key === " ") {event.preventDefault(); depart(planet);}
  });
  return planet;
}
let orbit = bodies[2], destination = null, phase = 0, x = 0, y = 0, heading = 0;
let playing = !matchMedia("(prefers-reduced-motion: reduce)").matches;
toggle.textContent = playing ? "Pause" : "Play";
statusLine.textContent = "Orbiting Earth";
const menu = document.querySelector("#menu-anchor");
menu.addEventListener("click", event => event.stopPropagation());
const list = document.querySelector("#location-list");
const entriesByBody = new Map();
let archiveMessage = "Loading locations…";

function showOrbitLocations() {
  menu.style.display = orbit ? "" : "none";
  if (!orbit) return;
  orbit.node.parentNode.append(orbit.node);
  orbit.node.append(menu);
  document.querySelector("#location-heading").textContent = orbit.name + " locations";
  const entries = orbit === labStation
    ? (entriesByBody.get("Asteroid Belt") || []).filter(entry => entry.id === "loc-stikrok-lab")
    : entriesByBody.get("bod-" + orbit.name.toLowerCase()) || [];
  list.replaceChildren(...entries.map(({name, href, emblems}) => {
    const link = document.createElement("a");
    link.href = href;
    const label = document.createElement("span");
    label.textContent = name;
    link.append(label);
    for (const faction of emblems) {
      const icon = document.createElement("img");
      icon.className = "marker";
      icon.src = "../gm/lore/" + faction.emblem;
      icon.alt = faction.name;
      icon.title = faction.name;
      link.insertBefore(icon, link.lastChild);
    }
    return link;
  }));
  if (!entries.length) list.textContent = archiveMessage;
  fitMenu();
}

function fitMenu() {
  if (!orbit) return;
  const panel = menu.firstElementChild;
  menu.setAttribute("width", panel.offsetWidth);
  menu.setAttribute("height", panel.offsetHeight);
  positionMenu();
}
new ResizeObserver(fitMenu).observe(menu.firstElementChild);

function positionMenu() {
  if (!orbit || !Number.isFinite(orbit.x)) return;
  const width = menu.width.baseVal.value;
  menu.setAttribute("x", orbit.x + 14 + width <= 328 ? 14 : -width - 14);
  menu.setAttribute("y", Math.min(10, 256 - orbit.y - menu.height.baseVal.value));
}

const concealedBodies = [bodies.find(body => body.name === "Mercury"), labStation];

function applyEra(entities, era, spoilerFree = false) {
  for (const body of concealedBodies) {
    body.node.style.display = spoilerFree ? "none" : "";
    if (body.track) body.track.style.display = body.node.style.display;
  }
  if (spoilerFree && (concealedBodies.includes(orbit) || concealedBodies.includes(destination))) {
    destination = null;
    orbit = bodies[2];
    estimate.hidden = true;
    closeEncounter();
    setPlaying(playing);
    statusLine.textContent = "Orbiting Earth";
    advance(0);
  }
  const date = era.end;
  entriesByBody.clear();
  const shattered = !spoilerFree && date >= "2024-11-30";
  document.querySelector("#earth-intact").setAttribute("display", shattered ? "none" : "inline");
  document.querySelector("#earth-rubble").setAttribute("display", shattered ? "inline" : "none");
  bodies[2].node.querySelector("text").textContent = shattered ? "EARTH RUBBLE" : "EARTH";
  const factions = new Map(entities.filter(entry => entry.type === "faction").map(entry => [entry.id, entry]));
  for (const entry of entities) {
    if (entry.type !== "location" || entry.status !== "published" || !visibleAt(entry, date)) continue;
    if (entry.id === "loc-last-stikrok-mothership" && era.name !== "Founding Era") continue;
    const fields = stateAt(entry, date);

    const body = fields.body || fields.region;
    if (spoilerFree && (body === "bod-mercury" || entry.id === "loc-stikrok-lab")) continue;
    if (!entriesByBody.has(body)) entriesByBody.set(body, []);
    const owners = fields.affiliations || fields.jurisdictions || [fields.jurisdiction];
    const emblems = [...new Set(owners)].map(id => factions.get(id)).filter(Boolean)
      .map(faction => ({name:faction.title, ...stateAt(faction,date)}))
      .filter(faction => /^media\/[\w.-]+$/i.test(faction.emblem));
    entriesByBody.get(body).push({
      emblems,
      id: entry.id,
      name: fields.name || entry.title,
      href: fields.body === "bod-earth" && !/ship|station|^ark$/i.test(fields.kind || "")
        ? "../gm/lore/#/e/" + encodeURIComponent(entry.id) + "?d=" + date
        : "../gm/locations/?" + new URLSearchParams({id:entry.id, date, era:era.start})
    });
  }
  const neptune = entriesByBody.get("bod-neptune") || [];
  for (const [id, name] of [
    ["fac-sol-correction-bureau", "Sol Correctional Facility"],
    ["fac-national-fascist-powers", "NFP Correctional Facility"]
  ]) {
    const faction = factions.get(id);
    const fields = stateAt(faction, date);
    neptune.push({name, emblems:[{name:faction.title, emblem:fields.emblem || faction.fields.emblem}],
      href:"../gm/setgen/?" + new URLSearchParams({mode:"locations", faction:id, type:"facility"})});
  }
  entriesByBody.set("bod-neptune", neptune);
  for (const entries of entriesByBody.values()) entries.sort((a,b) => a.name.localeCompare(b.name));
  archiveMessage = "No locations recorded.";
  showOrbitLocations();
}

async function loadLocations() {
  try {
    const response = await fetch("../gm/lore/data/archive.json");
    if (!response.ok) throw new Error("Archive unavailable");
    const {config, entities} = await response.json();
    const chapter = config.timelines?.[0] || config;
    const eras = chapter.eras.filter(era => !["Pre-War Era", "War Era"].includes(era.name));
    const select = document.querySelector("#era");
    for (const era of eras) select.add(new Option(era.name, era.start));
    const founding = eras.find(era => era.name === "Founding Era");
    if (founding) select.add(new Option("Spoiler free", "spoiler-free"));
    select.value = eras.at(-1).start;
    const wantedEra = window.kosTravelEra?.();
    if (wantedEra && [...select.options].some(option => option.value === wantedEra)) select.value = wantedEra;
    const update = () => {
      const spoilerFree = select.value === "spoiler-free";
      applyEra(entities, spoilerFree ? founding : eras[select.selectedIndex], spoilerFree);
    };
    select.addEventListener("change", update);
    select.disabled = false;
    update();
  } catch {
    archiveMessage = "Could not load locations.";
  }
  showOrbitLocations();
}
showOrbitLocations();
loadLocations();
const cartographer = document.querySelector("#cartographer");
const estimate = document.querySelector("#course-estimate");
let cruiseSpeed = 58;
function estimatedDistance(target) {
  if (!target.name) return Math.hypot(target.x-x, target.y-y);
  // Follow the same moving target and capture radius as the flight simulation.
  let sx = x, sy = y, angle = target.angle, length = 0;
  const dt = 1/60;
  for (let steps = 0; steps < 36000; steps++) {
    angle += target.speed * dt;
    const dx = target.radius*Math.cos(angle)-sx, dy = target.radius*Math.sin(angle)-sy;
    const distance = Math.hypot(dx,dy);
    const remaining = distance-target.size-9;
    if (remaining <= cruiseSpeed*dt) return length + Math.max(0,remaining);
    const step = cruiseSpeed*dt;
    sx += step*dx/distance;
    sy += step*dy/distance;
    length += step;
  }
  return Infinity;
}
function refreshEstimate() {
  if (estimate.hidden || !destination) return;
  const cost = estimatedDistance(destination)/unitsPerAstrometer * burnRate/100;
  const share = fuel > 0 ? (100*cost/fuel).toFixed(1)+"% of fuel aboard" : "tank empty";
  if (!Number.isFinite(cost)) { estimate.textContent = "Target outside interception estimate."; return; }
  estimate.textContent = "Estimated burn: "+cost.toFixed(2)+" L · "+share+(cost > fuel ? " · Refill needed" : "");
}
cartographer.onchange = () => {
  if (!cartographer.checked && !estimate.hidden) {
    estimate.hidden = true;
    setPlaying(false);
  }
};
refill.addEventListener("click", refreshEstimate);
capacityInput.addEventListener("change", refreshEstimate);
rateInput.addEventListener("input", refreshEstimate);
function depart(target, preview = cartographer.checked) {
  if (eventActive || failed) return;
  destination = target;
  orbit = null;
  showOrbitLocations();
  statusLine.textContent = target.name ? "Course to " + target.name : "Course to waypoint";
  if (preview) {
    setPlaying(false);
    estimate.hidden = false;
    refreshEstimate();
    toggle.textContent = "Start course";
  }
}
chart.addEventListener("click", event => {
  const point = new DOMPoint(event.clientX,event.clientY).matrixTransform(chart.getScreenCTM().inverse());
  if (Math.abs(point.x)<=330 && Math.abs(point.y)<=258) depart(point);
});
const eventBox = document.querySelector("#travel-event");
const eventLink = document.querySelector("#event-link");
let eventActive = false, engagementRequired = false;
function nextEventDelay() {
  return 5 + Math.random() * 10;
}
let secondsToEvent = nextEventDelay();
function setPlaying(value) {
  playing = value;
  toggle.textContent = playing ? "Pause" : "Play";
}
function discover(outOfFuel = false) {
  const settlement = !outOfFuel && Math.random() < 0.25;
  showDiscovery(settlement ? "Random settlement" : "Random encounter",
    "../gm/setgen/?mode=" + (settlement ? "locations" : "encounters"),
    outOfFuel ? "Tank empty · Encounter detected" : settlement ? "Settlement discovered" : "Encounter detected",
    outOfFuel);
}
function showDiscovery(label, href, message, outOfFuel) {
  document.querySelector("#event-fuel-alert").hidden = !outOfFuel;
  eventLink.textContent = label + " ↗";
  eventLink.href = href;
  // Radar lets the crew choose: engage, bypass, or (for the GM) cancel. Without Radar, Continue travel just continues.
  const radar = label === "Random encounter" && !!vessel && vessel.has("Radar");
  engagementRequired = false;
  if (radar) eventLink.textContent = "Engage encounter ↗";
  const resume = document.querySelector("#continue-travel");
  resume.textContent = radar ? "Bypass encounter" : failed ? "Return to ship" : "Continue travel";
  resume.dataset.bypass = radar ? "1" : "";
  document.querySelector("#cancel-encounter").hidden = !radar;
  resume.disabled = false;
  toggle.disabled = failed;
  eventLink.onclick = () => {
    engagementRequired = false;
    resume.dataset.bypass = "";
    document.querySelector("#cancel-encounter").hidden = true;
    resume.disabled = false;
    toggle.disabled = failed;
    resume.textContent = failed ? "Return to ship" : "Continue travel";
  };
  statusLine.textContent = message;
  eventBox.setAttribute("x", x + 180 <= 330 ? x + 12 : x - 178);
  eventBox.style.display = "";
  const height = eventBox.firstElementChild.offsetHeight;
  eventBox.setAttribute("height", height);
  eventBox.setAttribute("y", Math.min(256 - height, Math.max(-256, y + 10)));
  eventActive = true;
  document.querySelector("#wait").disabled = document.querySelector("#fix").disabled = failed;
  secondsToEvent = nextEventDelay();
  setPlaying(false);
  eventLink.focus({preventScroll:true});
}
function closeEncounter() {
  eventActive = engagementRequired = false;
  document.querySelector("#wait").disabled = document.querySelector("#fix").disabled = false;
  eventBox.style.display = "none";
  document.querySelector("#continue-travel").disabled = false;
  toggle.disabled = failed;
}
function continueTravel() {
  if (engagementRequired) eventLink.click();
  closeEncounter();
  if (failed) {
    statusLine.textContent = "System Failure · Holding position";
    document.querySelector("#fix").focus();
    return;
  }
  if (destination) depart(destination, false);
  else statusLine.textContent = orbit ? "Orbiting "+orbit.name : "Holding position";
  if (destination && fuel === 0) statusLine.textContent = "Tank empty · Refill to resume course";
  setPlaying(true);
  toggle.focus({preventScroll:true});
}
eventBox.addEventListener("click", event => event.stopPropagation());
document.querySelector("#continue-travel").onclick = event => {
  const bypassed = event.currentTarget.dataset.bypass === "1";
  continueTravel();
  if (bypassed) statusLine.textContent = "Encounter bypassed · " + statusLine.textContent;
};
document.querySelector("#cancel-encounter").onclick = continueTravel;
toggle.onclick = () => {
  estimate.hidden = true;
  if (eventActive) continueTravel(); else setPlaying(!playing);
};
function advance(dt, waiting = false) {
  for (const p of bodies) {
    p.angle += p.speed * dt;
    p.x = p.radius * Math.cos(p.angle);
    p.y = p.radius * Math.sin(p.angle);
    p.node.setAttribute("transform", "translate("+p.x+" "+p.y+")");
  }
  if (!failed && destination && fuel > 0) {
    const dx = destination.x-x, dy = destination.y-y;
    const distance = Math.hypot(dx,dy);
    const capture = destination.name ? destination.size+9 : 0;
    heading = Math.atan2(dy,dx);
    const fuelRange = burnRate > 0 ? fuel * 100 * unitsPerAstrometer / burnRate : Infinity;
    const step = Math.min(cruiseSpeed*dt, fuelRange, Math.max(0,distance-capture));
    x += step*Math.cos(heading);
    y += step*Math.sin(heading);
    recordTravel(step);
    if (fuel === 0) discover(true);
    else if (vessel && step > 0 && Math.random() < failureChance(vessel.failure, step / unitsPerAstrometer)) stopForFailure();
    if (!failed && !eventActive && dt && distance <= capture+step+.001) {
      if (destination.name) {orbit = destination; phase = heading+Math.PI;}
      showOrbitLocations();
      statusLine.textContent = orbit ? "Orbiting "+orbit.name : "Holding position";
      destination = null;
    }
  }
  if (orbit) {
    phase += dt*1.15;
    x = orbit.x+(orbit.size+9)*Math.cos(phase);
    y = orbit.y+(orbit.size+9)*Math.sin(phase);
    heading = phase+Math.PI/2;
    positionMenu();
  }
  if (dt > 0 && (!failed || waiting) && !eventActive) {
    secondsToEvent -= dt;
    if (secondsToEvent <= 0) discover();
  }
  course.setAttribute("d", destination ? "M "+x+" "+y+" L "+destination.x+" "+destination.y : "");
  ship.setAttribute("transform","translate("+x+" "+y+") rotate("+heading*180/Math.PI+")");
}
// Ships and voyage are saved in this browser (and in the GM Engine file).
const shipsKey = "kos-travel-ships";
const voyageKey = "kos-travel-state";
const enemyPanel = document.querySelector("#enemy-manifest");
const enemyMessage = document.querySelector("#enemy-message");
const clearEnemy = document.querySelector("#clear-enemy");
function readShips() {
  try { return JSON.parse(localStorage.getItem(shipsKey)) || {}; } catch { return {}; }
}
function writeShips(ships) {
  try { localStorage.setItem(shipsKey, JSON.stringify(ships)); } catch { /* storage full or unavailable */ }
}
function hullSaver(side) {
  return (key, value) => {
    const ships = readShips();
    if (!ships[side]) return;
    ships[side][key] = value;
    writeShips(ships);
  };
}
function boardCrew(record, saved, fresh) {
  vessel = readShip(record);
  failed = false;
  document.querySelector("#failure-banner").hidden = true;
  toggle.disabled = false;
  cruiseSpeed = vessel.speed * unitsPerAstrometer;
  burnRate = vessel.fuel;
  rateInput.value = burnRate;
  setCapacity(vessel.tank);
  if (fresh) {
    closeEncounter();
    destination = null;
    orbit = bodies[2];
    statusLine.textContent = "Orbiting Earth";
    estimate.hidden = true;
    setPlaying(false);
    showOrbitLocations();
    traveled = litersUsed = 0;
    distanceDisplay.textContent = litersDisplay.textContent = "0.00";
    fuel = vessel.tank;
  }
  fuelDirty = false;
  updateTank();
  for (const control of document.querySelectorAll(".fuel .stepper input,.fuel .stepper button")) control.disabled = true;
  displayShip(vessel, undefined, {current:saved, onChange:hullSaver("crew"), onRename:name => {
    const ships = readShips();
    if (ships.crew?.record) { ships.crew.record.shipName = name; writeShips(ships); }
    document.querySelector("#import-message").textContent = "Aboard " + name;
  }});
  advance(0);
}
function showEnemy(record, saved) {
  const enemy = readShip(record);
  displayShip(enemy, enemyPanel, {current:saved, onChange:hullSaver("enemy")});
  clearEnemy.hidden = false;
  enemyMessage.textContent = "";
}

let importSequence = 0;
const fileInput = document.querySelector("#ship-file");
document.querySelector("#import-ship").onclick = () => fileInput.click();
fileInput.onchange = async () => {
  const file = fileInput.files[0];
  if (!file) return;
  const sequence = ++importSequence;
  fileInput.value = "";
  const message = document.querySelector("#import-message");
  try {
    const record = JSON.parse(await file.text());
    readShip(record);
    if (sequence !== importSequence) return;
    saveFuel();
    boardCrew(record, null, true);
    writeShips({...readShips(), crew:{record}});
    saveVoyage();
    message.textContent = "Imported " + vessel.shipName;
  } catch(error) {
    if(sequence === importSequence) message.textContent = "Could not import ship. " + error.message;
  }
};

const enemyFile = document.querySelector("#enemy-file");
document.querySelector("#import-enemy").onclick = () => enemyFile.click();
enemyFile.onchange = async () => {
  const file = enemyFile.files[0];
  if (!file) return;
  enemyFile.value = "";
  try {
    const record = JSON.parse(await file.text());
    showEnemy(record, null);
    writeShips({...readShips(), enemy:{record}});
  } catch(error) {
    enemyMessage.textContent = "Could not import ship. " + error.message;
  }
};
clearEnemy.onclick = () => {
  enemyPanel.hidden = true;
  clearEnemy.hidden = true;
  enemyMessage.textContent = "";
  const ships = readShips();
  delete ships.enemy;
  writeShips(ships);
};

function voyage() {
  return {x, y, heading, phase, orbit:orbit?.name || null,
    destination:destination ? (destination.name ? {name:destination.name} : {x:destination.x, y:destination.y}) : null,
    traveled, litersUsed, fuel, capacity:tank.max, burnRate, era:document.querySelector("#era").value || savedEra || null,
    angles:bodies.map(body => body.angle)};
}
let lastVoyage = "", savedEra = null;
function saveVoyage() {
  const text = JSON.stringify(voyage());
  if (text === lastVoyage) return;
  lastVoyage = text;
  try { localStorage.setItem(voyageKey, text); } catch { /* storage full or unavailable */ }
}
function restoreVoyage() {
  let saved;
  try { saved = JSON.parse(localStorage.getItem(voyageKey)); } catch { return; }
  if (!saved || typeof saved !== "object") return;
  const num = (value, fallback = 0) => Number.isFinite(value) ? value : fallback;
  if (Array.isArray(saved.angles)) saved.angles.forEach((angle, i) => { if (bodies[i] && Number.isFinite(angle)) bodies[i].angle = angle; });
  traveled = num(saved.traveled); litersUsed = num(saved.litersUsed);
  distanceDisplay.textContent = traveled.toFixed(2);
  litersDisplay.textContent = litersUsed.toFixed(2);
  if (!vessel && Number.isFinite(saved.burnRate) && saved.burnRate >= 0) { burnRate = saved.burnRate; rateInput.value = burnRate; }
  if (!vessel && Number.isFinite(saved.capacity) && saved.capacity >= 0.01) setCapacity(saved.capacity);
  if (Number.isFinite(saved.fuel)) fuel = Math.min(Math.max(0, saved.fuel), tank.max);
  updateTank();
  x = num(saved.x); y = num(saved.y); heading = num(saved.heading); phase = num(saved.phase);
  orbit = saved.orbit ? bodies.find(body => body.name === saved.orbit) || null : null;
  const target = saved.destination;
  destination = target ? (target.name ? bodies.find(body => body.name === target.name) || null
    : Number.isFinite(target.x) && Number.isFinite(target.y) ? {x:target.x, y:target.y} : null) : null;
  if (!orbit && !destination && !saved.orbit && !Number.isFinite(saved.x)) orbit = bodies[2];
  savedEra = typeof saved.era === "string" ? saved.era : null;
  statusLine.textContent = orbit ? "Orbiting " + orbit.name : destination ? "Course to " + (destination.name || "waypoint") + " · paused" : "Holding position";
  setPlaying(false);
  showOrbitLocations();
  lastVoyage = JSON.stringify(voyage());
}
window.kosTravelEra = () => savedEra;

{
  // Restore saved ships, then the voyage. A ship set from the Vehicle Generator arrives "fresh": full tank.
  const ships = readShips();
  const fresh = !!ships.crew?.fresh;
  if (ships.crew?.record) {
    try { boardCrew(ships.crew.record, ships.crew, false); } catch { delete ships.crew; }
  }
  if (ships.enemy?.record) {
    try { showEnemy(ships.enemy.record, ships.enemy); } catch { delete ships.enemy; }
  }
  restoreVoyage();
  if (vessel) document.querySelector("#import-message").textContent = (fresh ? "New crew ship · " : "Aboard ") + vessel.shipName;
  if (fresh && vessel) { fuel = tank.max; updateTank(); saveVoyage(); }
  if (ships.crew) delete ships.crew.fresh;
  if (fresh || JSON.stringify(ships) !== JSON.stringify(readShips())) writeShips(ships);
}
setInterval(saveVoyage, 2000);
addEventListener("pagehide", saveVoyage);
document.addEventListener("visibilitychange", () => { if (document.hidden) saveVoyage(); });

function stopForFailure() {
  failed = true;
  setPlaying(false);
  toggle.disabled = true;
  document.querySelector("#failure-banner").hidden = false;
  statusLine.textContent = "System Failure";
  document.querySelector("#fix").focus();
}
document.querySelector("#wait").onclick = () => {
  if (!failed || eventActive) return;
  statusLine.textContent = "Waited 5 seconds · Holding position";
  advance(5, true);
};
document.querySelector("#fix").onclick = () => {
  failed = false;
  document.querySelector("#failure-banner").hidden = true;
  toggle.disabled = false;
  statusLine.textContent = destination ? "Course to " + (destination.name || "waypoint") : "Holding position";
  setPlaying(true);
  toggle.focus();
};

advance(0);
let last;
function frame(now) {
  if (!failed && (playing || (destination && !eventActive))) advance(playing && last !== undefined ? Math.min((now-last)/1000,.1) : 0);
  last = now;
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
