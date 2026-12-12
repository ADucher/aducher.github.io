const WEAPON_DP={
  Melee:{Light:2,Medium:4,Heavy:6,Colossal:8},
  "Medium range":{Light:0,Medium:2},
  "Long range":{Medium:2,Heavy:4},
  "Extreme range":{Heavy:4,Colossal:6},
  Shield:{Light:2,Medium:3,Heavy:4,Colossal:5}
};
const WTYPES=Object.keys(WEAPON_DP);
const WEAPON_RANGE={"Medium range":[0,25],"Long range":[10,75],"Extreme range":[75,250]};
const canPrecision=w=>w.type==="Long range"||w.type==="Extreme range";
function weaponRange(w){
  const range=WEAPON_RANGE[w.type];
  if(!range) return "";
  const [min,max]=range;
  const bonus=w.precision && canPrecision(w)?50:0;
  return (min?min+"–":"Up to ")+(max+bonus)+" m";
}
function setWeaponType(w,type){
  w.type=type;
  const allowed=Object.keys(WEAPON_DP[type]);
  if(!allowed.includes(w.size)){
    const sizes=Object.keys(WEAPON_DP.Melee);
    w.size=sizes.indexOf(w.size)<sizes.indexOf(allowed[0])?allowed[0]:allowed[allowed.length-1];
  }
  if(!canPrecision(w)) w.precision=false;
}
function weaponDP(w,shieldProficiency){
  const base=WEAPON_DP[w.type][w.size];
  return w.type==="Shield"?base*(shieldProficiency?2:1):base;
}
function maxFireRate(size){
  return size==="Light"?3:size==="Medium"?2:1;
}
function fireRate(w){
  const max=maxFireRate(w.size);
  const value=Math.trunc(Number(w.fireRate));
  return value>0?Math.min(value,max):max;
}
function fireRateOptions(w){
  return Array.from({length:maxFireRate(w.size)},(_,i)=>
    `<option value="${i+1}"${fireRate(w)===i+1?" selected":""}>${i+1}</option>`
  ).join("");
}
const SHIELD_RULES="Shield Proficiency doubles shield DP. Each shield tier adds +1 to hit. A shield bash deals CQC damage and knocks the target Prone if the hit roll totals at least 5 above the target’s PP.";
