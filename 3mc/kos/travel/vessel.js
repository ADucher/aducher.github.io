const $ = id => document.getElementById(id);
const tiers = ["", "I", "II", "III"];

export function readShip(record) {
  const ship = record?.ship;
  if (!ship || !record.shipName?.trim?.() || !Array.isArray(record.upgrades)) throw Error("Choose a ship JSON exported by the Vehicle Generator.");
  for (const key of ["name","model","quality","flaw","interior"]) {
    if (typeof ship[key] !== "string") throw Error("Missing ship field: " + key);
  }
  for (const [key,min,max] of [["speed",0.1,1000],["fuel",0,1000],["failure",0,100],["cargo",0,1e7],["handling",1,3],["autopilot",0,3],["comfort",-1,3],["shp",0,1e8],["spp",0,1e8]]) {
    if (!Number.isFinite(ship[key]) || ship[key]<min || ship[key]>max || (["handling","comfort","autopilot"].includes(key) && !Number.isInteger(ship[key]))) throw Error("Invalid ship field: " + key);
  }
  const equipment = new Set(record.upgrades.map(item => item.name));
  const has = name => equipment.has(name);
  const num = value => Number.isFinite(value) ? value : null;
  const purchase = {base:num(ship.price), upgrades:num(record.upgradeTotal), haggler:num(record.hagglerTier) || 0,
    total:num(record.total) ?? num(record.subtotal) ?? num(ship.price), currency:typeof record.currency === "string" ? record.currency : "Gold"};
  const faction = record.faction && typeof record.faction.flag === "string" && /^player\/[\w./-]+$/.test(record.faction.flag)
    ? {name:String(record.faction.name || ""), flag:record.faction.flag} : null;
  return {...ship, shipName:record.shipName, has, purchase, faction, tank:has("Fuel Tank +") ? 12 : 6,
    failure:ship.failure / (has("Backup Systems") ? 2 : 1),
    handling:Math.min(3, ship.handling + Number(has("Maneuvering Thrusters"))),
    comfort:ship.comfort + Number(has("Crew Quarters")), cargo:ship.cargo * (has("Cargo Pod") ? 2 : 1),
    shp:ship.shp + (has("Reinforced Hull Plating") ? 20 : 0), spp:ship.spp + (has("Shield Capacitor") ? 5 : 0)};
}

export function failureChance(rate, distance) {
  return distance > 0 ? 1 - (1 - rate / 100) ** distance : 0;
}

document.addEventListener("click", event => {
  const button = event.target.closest?.(".manifest .mstep button");
  if (!button) return;
  const input = button.parentElement.querySelector("input");
  const current = Number.isFinite(input.valueAsNumber) ? input.valueAsNumber : 0;
  let next = Number((current + Number(button.dataset.d)).toFixed(6));
  if (input.min !== "") next = Math.max(Number(input.min), next);
  input.value = String(next);
  input.dispatchEvent(new Event("input", {bubbles:true}));
});

function vitals(v, root, opts = {}) {
  const amount = root.querySelector(".hit-amount");
  const box = root.querySelector(".vitals");
  box.replaceChildren();
  for (const [key,label,max,restore] of [["shp","SHP",v.shp,"Repair"],["spp","SPP",v.spp,"Recharge"]]) {
    let current = Number.isFinite(opts.current?.[key]) ? Math.min(max, Math.max(0, opts.current[key])) : max;
    const row = document.createElement("div");
    row.className = "vital " + key;
    const name = document.createElement("b");
    name.textContent = label;
    const output = document.createElement("output");
    const bar = document.createElement("span");
    bar.className = "bar";
    bar.setAttribute("aria-hidden", "true");
    const fill = document.createElement("i");
    bar.append(fill);
    const render = () => {
      output.textContent = current + " / " + max;
      fill.style.width = (max ? current / max * 100 : 0) + "%";
      row.classList.toggle("low", max > 0 && current <= max * .25);
    };
    const action = (text, sign) => {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = text;
      button.setAttribute("aria-label", text + " " + label);
      button.onclick = () => {
        if (!amount.reportValidity()) return;
        current = Math.min(max, Math.max(0, current + sign * amount.valueAsNumber));
        render();
        opts.onChange?.(key, current);
      };
      return button;
    };
    row.append(name, output, action("Damage", -1), action(restore, 1), bar);
    render();
    box.append(row);
  }
}

export function displayShip(v, root = $("manifest"), opts = {}) {
  const part = name => root.querySelector("." + name);
  root.hidden = false;
  const logo = document.createElement("img");
  logo.className = "maker-logo";
  logo.src = "../gm/ships/logos/" + String(v.name).toLowerCase() + ".png";
  logo.alt = v.name + " logo";
  logo.width = logo.height = 48;
  logo.onerror = () => logo.remove();
  const shipName = document.createElement("span");
  shipName.textContent = v.shipName;
  const logos = [];
  if (v.faction) {
    const flag = document.createElement("img");
    flag.className = "maker-logo";
    flag.src = "../" + v.faction.flag;
    flag.alt = flag.title = v.faction.name;
    flag.width = flag.height = 48;
    flag.onerror = () => flag.remove();
    logos.push(flag);
  }
  logo.title = v.name;
  part("vessel-name").replaceChildren(...logos, logo, shipName);
  if (opts.onRename) part("vessel-name").append(renameButton(v, shipName, opts.onRename));
  const flag = (name, text) => v.has(name) ? text : "";
  const money = n => n.toLocaleString("en-US") + " " + v.purchase.currency;
  const rows = [
    ["Model", v.name + " " + v.model + " · Ship tier " + tiers[v.tier]],
    ...(v.purchase.total != null ? [["Price", money(v.purchase.total), !v.purchase.upgrades && !v.purchase.haggler ? "" : [
      v.purchase.base != null ? "Ship " + money(v.purchase.base) : "",
      v.purchase.upgrades ? "upgrades " + money(v.purchase.upgrades) : "",
      v.purchase.haggler ? "Haggler " + tiers[v.purchase.haggler] + " −" + v.purchase.haggler * 10 + "%" : ""].filter(Boolean).join(" · ")]] : []),
    ["Made by", v.madeBy], ["Quality",v.quality], ["Flaw",v.flaw], ["Interior",v.interior],
    ["Speed",v.speed + " Astrometers/s"],
    ["System failure",v.failure + "% per Astrometer", v.has("Backup Systems") ? "Backup Systems · failure rate halved" : "No backup system"],
    ["Autopilot",["None","Tier I · Basic navigation","Tier II · Basic special maneuvers","Tier III · Complex special maneuvers"][v.autopilot]],
    ["Handling","Tier " + tiers[v.handling] + " · " + ["","Disadvantage for Pilot I","No disadvantage","Advantage for Pilot I"][v.handling],flag("Maneuvering Thrusters","Maneuvering Thrusters · +1 tier, maximum III")],
    ["Comfort","Tier " + (tiers[v.comfort] || v.comfort) + " · " + (v.comfort>0?"+":"") + v.comfort + " Charisma aboard",flag("Crew Quarters","Crew Quarters · +1 comfort tier")],
    ["Cargo capacity",v.cargo + " m³",flag("Cargo Pod","Cargo Pod · double capacity")],
    ["Fuel",v.fuel + " Vesperite L / 100 Astrometers · " + v.tank + " L tank",flag("Fuel Tank +","Fuel Tank + · double capacity")],
    ["Escape pod",v.has("Escape Pod") ? "Installed · crew evacuation" : "None"],
    ["Radar",v.has("Radar") ? "Installed · engage or bypass encounters" : "None"],
    ["Max SHP",v.shp,flag("Reinforced Hull Plating","Reinforced Hull Plating · +20 SHP")],
    ["Max SPP",v.spp,flag("Shield Capacitor","Shield Capacitor · +5 SPP")]
  ];
  vitals(v, root, opts);
  part("vessel-stats").replaceChildren();
  for (const [name,value,note] of rows) {
    const term=document.createElement("dt"), detail=document.createElement("dd");
    term.textContent=name;
    detail.textContent=value;
    if(note){const small=document.createElement("small");small.textContent=note;detail.append(small);}
    part("vessel-stats").append(term,detail);
  }
  const gear=[["Turret",6],["Cannon",10],["Grappling Hook",0]].filter(([name])=>v.has(name));
  part("gunnery").hidden=!gear.length;
  part("weapon-rolls").replaceChildren();
  part("roll-result").textContent="";
  for(const [name,damage] of gear){
    const button=document.createElement("button");
    button.type="button";
    const title=document.createElement("b"), spec=document.createElement("small");
    title.textContent=name;
    spec.textContent="Hit D20+AGI"+(damage?" · Dmg D"+damage+"+AGI":"");
    button.append(title,spec);
    button.onclick=()=>{
      if(!part("gunner").reportValidity())return;
      const agility=part("gunner").valueAsNumber;
      const roll=die=>1+Math.floor(Math.random()*die)+agility;
      part("roll-result").textContent=name+" · hit "+roll(20)+(damage?" · damage "+roll(damage):"");
    };
    part("weapon-rolls").append(button);
  }
  if (root.id === "manifest") openCargo(v);
}

// Crew ship renaming: ✎ turns the name into a text box (Enter saves, Escape cancels).
function renameButton(v, label, onRename) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "rename";
  button.textContent = "Edit";
  button.title = "Rename ship";
  button.setAttribute("aria-label", "Rename " + v.shipName);
  button.onclick = () => {
    const box = document.createElement("input");
    box.className = "rename-box";
    box.value = v.shipName;
    box.maxLength = 40;
    box.setAttribute("aria-label", "New ship name");
    let finished = false;
    const done = save => {
      if (finished) return;
      finished = true;
      const name = box.value.trim().replace(/\s+/g, " ");
      box.replaceWith(label);
      button.hidden = false;
      if (!save || !name || name === v.shipName) return;
      const oldKey = cargoKey(v);
      v.shipName = name;
      try {
        const cargo = localStorage.getItem(oldKey);
        if (cargo !== null) { localStorage.setItem(cargoKey(v), cargo); localStorage.removeItem(oldKey); }
      } catch {}
      label.textContent = name;
      button.setAttribute("aria-label", "Rename " + name);
      onRename(name);
      openCargo(v);
    };
    box.onkeydown = event => {
      if (event.key === "Enter") { event.preventDefault(); done(true); }
      if (event.key === "Escape") { event.preventDefault(); done(false); }
    };
    box.onblur = () => done(true);
    label.replaceWith(box);
    button.hidden = true;
    box.focus();
    box.select();
  };
  return button;
}
const cargoKey = v => "kos-ship-cargo:" + JSON.stringify([v.name, v.model, v.shipName]);

let catalogPromise;
function openCargo(v) {
  const key=cargoKey(v);
  let items=[];
  try{const saved=JSON.parse(localStorage.getItem(key));if(Array.isArray(saved))items=saved;}catch{}
  const form=$("cargo-form"), field=name=>form.elements.namedItem(name);
  let editing = null;
  function resetForm(){editing=null;form.reset();$("cargo-submit").textContent="Add cargo";$("cargo-cancel").hidden=true;}
  $("cargo-cancel").onclick=resetForm;
  resetForm();
  $("cargo-message").textContent="";
  const total=(kind)=>items.reduce((sum,item)=>sum+(item[kind]||0)*item.qty,0);
  function render(){
    $("cargo-list").replaceChildren();
    for(const item of items){
      const row=document.createElement("li");
      const title=document.createElement("span");
      title.textContent=item.name+" × "+item.qty;
      const meta=document.createElement("small");
      meta.textContent=item.volume+" L · "+item.weight+" g · "+(item.worth||0)+" Gold each"+(item.tier&&item.tier!=="Common"?" · "+item.tier:"");
      const acts=document.createElement("span");
      acts.className="acts";
      for(const [label,delta,aria] of [["−",-1,"Remove one"],["+",1,"Add one"],["Edit",0,"Edit"],["✕",-item.qty,"Remove all"]]){
        const button=document.createElement("button");button.type="button";button.textContent=label;
        button.setAttribute("aria-label",aria+" "+item.name);
        button.onclick=delta===0?()=>{
          editing=item;
          field("item").value=item.name;
          for(const key of ["qty","weight","volume","desc","worth","tier"])field(key).value=item[key] ?? field(key).defaultValue;
          $("cargo-submit").textContent="Save changes";
          $("cargo-cancel").hidden=false;
          $("add-cargo").open=true;
          field("item").focus();
        }:()=>{
          if(delta>0 && total("volume")+item.volume>v.cargo*1000){$("cargo-message").textContent="Cargo capacity exceeded.";return;}
          item.qty+=delta;if(!item.qty){items=items.filter(i=>i!==item);if(editing===item)resetForm();}save();
        };
        acts.append(button);
      }
      row.append(title,acts,meta);
      $("cargo-list").append(row);
    }
    $("cargo-load").textContent=(total("volume")/1000).toLocaleString(undefined,{maximumFractionDigits:6})+" / "+v.cargo+" m³ · "+(total("weight")/1000).toLocaleString(undefined,{maximumFractionDigits:3})+" kg · "+total("worth").toLocaleString()+" Gold";
  }
  function save(){
    $("cargo-message").textContent="";
    try{localStorage.setItem(key,JSON.stringify(items));}catch{$("cargo-message").textContent="Cargo is available for this session only.";}
    render();
  }
  let catalog={};
  catalogPromise ??= fetch("../player/data/items.json").then(r=>{if(!r.ok)throw Error();return r.json();}).then(data=>data.items).catch(()=>{catalogPromise=null;return {};});
  catalogPromise.then(data=>{
    catalog=data;
    $("cargo-ids").replaceChildren(...Object.keys(data).map(id=>new Option(data[id].name,id)));
  });
  field("item").oninput=()=>{
    const entry=catalog[field("item").value.trim().toUpperCase()];
    if(entry){field("weight").value=entry.weight||0;field("volume").value=entry.volume||0;field("worth").value=entry.value||0;field("desc").value=entry.desc||"";}
  };
  form.onsubmit=event=>{
    event.preventDefault();
    const raw=field("item").value.trim();if(!raw)return;
    const item={name:catalog[raw.toUpperCase()]?.name||raw,desc:field("desc").value.trim(),worth:field("worth").valueAsNumber,tier:field("tier").value,qty:field("qty").valueAsNumber,volume:field("volume").valueAsNumber,weight:field("weight").valueAsNumber};
    if(total("volume")-(editing ? editing.volume*editing.qty : 0)+item.volume*item.qty>v.cargo*1000){$("cargo-message").textContent="Cargo capacity exceeded.";return;}
    const existing=items.find(i=>i.name===item.name&&i.volume===item.volume&&i.weight===item.weight && i.worth===item.worth && i.desc===item.desc && i.tier===item.tier);
    if(editing)Object.assign(editing,item);else if(existing)existing.qty+=item.qty;else items.push(item);
    resetForm();save();
  };
  render();
}
