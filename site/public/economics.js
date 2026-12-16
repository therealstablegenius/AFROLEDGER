export const supplies = {
  AFK: {'100000':'100,000 AFK · launch-candidate scenario','30000000000000':'30 trillion AFK · earlier unratified scenario'},
  GDK: {'100000':'100,000 GDK · prior fixed-supply design'}
};

export const scenarios = {
  Conservative: [500, 1.07, 120, 0.25, 0.0015],
  Base: [1000, 1.10, 200, 0.40, 0.0025],
  Accelerated: [2000, 1.13, 300, 0.55, 0.0035]
};

const USD_SCALE = 100000000n;
const UNIT_SCALE = 10n ** 18n;
export const BLOCKS_PER_ERA = 210000n;

function decimal(value, scale, digits) {
  if (!/^\d{1,24}(?:\.\d{1,8})?$/.test(value)) {
    throw new Error('Enter a positive decimal or zero, with up to eight decimal places.');
  }
  const [whole, fraction=''] = value.split('.');
  return BigInt(whole) * scale + BigInt(fraction.padEnd(digits,'0'));
}

function tokenUnits(value) {
  if (!/^\d{1,24}(?:\.\d{1,18})?$/.test(value)) throw new Error('Enter token units with up to 18 decimal places.');
  const [integer, fraction=''] = value.split('.');
  return BigInt(integer)*UNIT_SCALE + BigInt(fraction.padEnd(18,'0'));
}

export function valueScenario({coin,cap,mode,amount,circulation,holdings}) {
  if (!Object.hasOwn(supplies,coin) || !Object.hasOwn(supplies[coin],cap)) throw new Error('Choose a supported supply scenario.');
  if (!['price','fdv'].includes(mode)) throw new Error('Choose a valuation input.');
  const total=BigInt(cap), circulating=circulation===''?null:tokenUnits(circulation), balance=holdings===''?null:tokenUnits(holdings);
  if ((circulating!==null&&circulating>total*UNIT_SCALE)||(balance!==null&&balance>total*UNIT_SCALE)) throw new Error('Circulating units and holdings must each be within the modeled cap.');
  const value=decimal(amount,USD_SCALE,8);
  const fdv=mode==='price'?value*total:value;
  const prorate=units=>units===null?null:fdv*units/(total*UNIT_SCALE);
  return {price:fdv/total,fdv,marketCap:prorate(circulating),position:prorate(balance)};
}

export function formatUsd(amount) {
  if (amount===null) return 'Enter units to calculate';
  if (amount===0n) return '$0';
  const wholePart=(amount/USD_SCALE).toLocaleString('en-US');
  const fraction=(amount%USD_SCALE).toString().padStart(8,'0').replace(/0+$/,'');
  return '$'+wholePart+(fraction?'.'+fraction:'');
}

export function emissionPreview(cap) {
  let subsidy=BigInt(cap)*UNIT_SCALE/(2n*BLOCKS_PER_ERA), distributed=0n;
  const rows=[];
  for(let era=0;subsidy>0n;era++){
    distributed+=subsidy*BLOCKS_PER_ERA;
    const fraction=(subsidy%UNIT_SCALE).toString().padStart(18,'0').replace(/0+$/,'');
    if(era<4) rows.push({
      firstBlock:Number(BigInt(era)*BLOCKS_PER_ERA),
      subsidy:(subsidy/UNIT_SCALE).toString()+(fraction?'.'+fraction:''),
      cumulative:(distributed/UNIT_SCALE).toLocaleString('en-US')
    });
    subsidy/=2n;
  }
  return {rows,distributed};
}

export function businessScenario(name) {
  if(!Object.hasOwn(scenarios,name)) throw new Error('Choose a business scenario.');
  const [start,growth,spend,networkShare,fee]=scenarios[name];
  const years=[];
  for(let month=0;month<36;month++){
    const year=Math.floor(month/12);
    years[year]??={year:2027+year,commerce:0,revenue:0};
    const members=Math.round(start*growth**month), active=Math.round(members*0.65);
    const commerce=active*spend*networkShare;
    Object.assign(years[year],{members,active});
    years[year].commerce+=commerce;
    years[year].revenue+=commerce*fee;
  }
  return {start,growth,spend,networkShare,fee,years};
}
