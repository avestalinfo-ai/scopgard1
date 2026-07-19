import React, { useState, useMemo } from 'react';
import { useBlankableNumber } from '../FormField';
import { Card, Badge, Divider, Button } from '../shared/UI';

// ═══════════════════════════════════════════════════════════════════════════
// UNIT CONVERTERS & SURFACE AREA CALCULATOR
// A self-contained reference tool — does NOT write to the project. Values here
// are for quick lookups only; users still enter scope area manually on each
// project tab (Painting / Insulation / Additional).
// ═══════════════════════════════════════════════════════════════════════════

// ─── Small bidirectional numeric field: editing either side updates the
// other instantly via the supplied conversion factor. Uses the same
// "blankable" behaviour as the rest of the app so a cleared field doesn't
// snap back to 0 while typing.
const TwinField: React.FC<{
  label: string; unitA: string; unitB: string; factor: number; // 1 unitA = factor unitB
  valueA: number; onChangeA: (v: number) => void;
}> = ({ label, unitA, unitB, factor, valueA, onChangeA }) => {
  const bA = useBlankableNumber(valueA, onChangeA);
  const valueB = valueA * factor;
  const bB = useBlankableNumber(valueB, v => onChangeA(v / factor));
  return (
    <div>
      <p className="text-xs text-gray-400 mb-1">{label}</p>
      <div className="grid grid-cols-2 gap-2">
        <div className="relative">
          <input type="number" value={bA.raw} placeholder="0" onFocus={bA.onFocus} onBlur={bA.onBlur} onChange={bA.onChange}
            className="w-full border border-gray-200 rounded-lg text-sm px-2.5 py-1.5 pr-14 font-mono focus:outline-none focus:ring-2 focus:ring-navy-500" />
          <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-gray-400 pointer-events-none">{unitA}</span>
        </div>
        <div className="relative">
          <input type="number" value={bB.raw} placeholder="0" onFocus={bB.onFocus} onBlur={bB.onBlur} onChange={bB.onChange}
            className="w-full border border-gray-200 rounded-lg text-sm px-2.5 py-1.5 pr-14 font-mono focus:outline-none focus:ring-2 focus:ring-navy-500" />
          <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-gray-400 pointer-events-none">{unitB}</span>
        </div>
      </div>
    </div>
  );
};

// ─── NumRaw-style plain numeric field for the shape calculator inputs ───────
const NField: React.FC<{ label: string; value: number; onChange: (v: number) => void; suffix?: string; step?: number }> = ({ label, value, onChange, suffix, step }) => {
  const b = useBlankableNumber(value, onChange);
  return (
    <div>
      <p className="text-xs text-gray-400 mb-1">{label}</p>
      <div className="relative">
        <input type="number" value={b.raw} placeholder="0" step={step} onFocus={b.onFocus} onBlur={b.onBlur} onChange={b.onChange}
          className="w-full border border-gray-200 rounded-lg text-sm px-2.5 py-1.5 pr-10 font-mono focus:outline-none focus:ring-2 focus:ring-navy-500" />
        {suffix && <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-gray-400 pointer-events-none">{suffix}</span>}
      </div>
    </div>
  );
};

type ShapeId = 'pipe'|'elbow'|'tee'|'reducer'|'flange'|'valve'|'ibeam'|'uchannel'|'langle'|'flatbar'|'flatplate'|'tank';

const SHAPES: { id: ShapeId; label: string; icon: string }[] = [
  { id: 'pipe',      label: 'Pipe / Cylinder',    icon: '⬭' },
  { id: 'elbow',     label: 'Elbow / Bend',       icon: '↪' },
  { id: 'tee',       label: 'T Tee',              icon: '⊤' },
  { id: 'reducer',   label: 'Reducer',            icon: '◭' },
  { id: 'flange',    label: 'Flange (Weld Neck)', icon: '◎' },
  { id: 'valve',     label: 'Valve (Gate/Ball)',  icon: '⚙' },
  { id: 'ibeam',     label: 'I-Beam / H-Beam',    icon: 'I' },
  { id: 'uchannel',  label: 'U-Channel',          icon: 'U' },
  { id: 'langle',    label: 'L-Angle',            icon: 'L' },
  { id: 'flatbar',   label: 'Flat Bar',           icon: '▬' },
  { id: 'flatplate', label: 'Flat Plate',         icon: '▭' },
  { id: 'tank',      label: 'Tank / Vessel',      icon: '⬤' },
];

interface ListItem { id: string; shape: ShapeId; label: string; qty: number; saPerItemM2: number; }

export const ConverterTab: React.FC = () => {
  // ── Section 1: Metric <-> Imperial converter state (each field independent) ──
  const [lenMM, setLenMM]       = useState(1000);   // Length & DFT: mm <-> inches
  const [micron, setMicron]     = useState(75);      // Micrometers <-> mils
  const [areaM2, setAreaM2]     = useState(1);        // m² <-> ft²
  const [cm2, setCm2]           = useState(10000);    // cm² <-> in²
  const [volM3, setVolM3]       = useState(1);        // m³ <-> ft³
  const [kg, setKg]             = useState(1000);      // kg <-> lb
  const [kgm3, setKgm3]         = useState(1);          // kg/m³ <-> lb/ft³
  const [litres, setLitres]     = useState(1);          // L <-> US gal

  const [showRef, setShowRef] = useState(false);

  // ── Section 2/3: Shape SA calculator ──
  const [shape, setShape] = useState<ShapeId>('pipe');
  const [f, setF] = useState<Record<string, number>>({
    od: 219, length: 6, qty: 1,             // pipe
    bendRadiusFactor: 1.5, degrees: 90,     // elbow
    runLength: 0.6, branchLength: 0.3,      // tee
    od1: 219, od2: 168, redLength: 0.3,     // reducer
    flangeOd: 340, boreOd: 219, rimWidth: 0.03, // flange
    valveLenFactor: 2,                      // valve
    depth: 200, flangeWidth: 100, beamLength: 6, // beam
    channelDepth: 150, channelWidth: 75, channelLength: 6, // u-channel
    leg1: 75, leg2: 75, angleLength: 6,     // l-angle
    barWidth: 100, barThickness: 10, barLength: 3, // flat bar
    plateWidth: 1, plateHeight: 2, plateThickness: 0.01, // flat plate (m)
    tankD: 3, tankH: 6,                     // tank
  });
  const setV = (k: string, v: number) => setF(s => ({ ...s, [k]: v }));

  const [list, setList] = useState<ListItem[]>([]);

  // ── SA calculation per selected shape — all outputs in m² per item ──
  const saPerItem = useMemo((): number => {
    const mm2m = (v: number) => v / 1000; // mm -> m
    switch (shape) {
      case 'pipe': {
        const d = mm2m(f.od);
        return Math.PI * d * f.length;
      }
      case 'elbow': {
        const d = mm2m(f.od);
        const radius = f.bendRadiusFactor * d;
        const arcLen = radius * (f.degrees * Math.PI / 180);
        return Math.PI * d * arcLen;
      }
      case 'tee': {
        const d = mm2m(f.od);
        return Math.PI * d * (f.runLength + f.branchLength);
      }
      case 'reducer': {
        const r1 = mm2m(f.od1) / 2, r2 = mm2m(f.od2) / 2;
        const slant = Math.sqrt(f.redLength ** 2 + (r1 - r2) ** 2);
        return Math.PI * (r1 + r2) * slant;
      }
      case 'flange': {
        const rOuter = mm2m(f.flangeOd) / 2, rInner = mm2m(f.boreOd) / 2;
        const faces = 2 * Math.PI * (rOuter ** 2 - rInner ** 2);
        const rim = 2 * Math.PI * rOuter * f.rimWidth;
        return faces + rim;
      }
      case 'valve': {
        const d = mm2m(f.od);
        return Math.PI * d * (d * f.valveLenFactor);
      }
      case 'ibeam': {
        const b = mm2m(f.flangeWidth), dpt = mm2m(f.depth);
        const perimeter = 4 * b + 2 * dpt; // simplified profile perimeter
        return perimeter * f.beamLength;
      }
      case 'uchannel': {
        const b = mm2m(f.channelWidth), dpt = mm2m(f.channelDepth);
        const perimeter = 2 * dpt + 2 * b;
        return perimeter * f.channelLength;
      }
      case 'langle': {
        const a = mm2m(f.leg1), b = mm2m(f.leg2);
        const perimeter = 2 * (a + b);
        return perimeter * f.angleLength;
      }
      case 'flatbar': {
        const w = mm2m(f.barWidth), t = mm2m(f.barThickness);
        return 2 * (w + t) * f.barLength;
      }
      case 'flatplate': {
        const w = f.plateWidth, h = f.plateHeight, t = f.plateThickness;
        return 2 * w * h + 2 * t * (w + h);
      }
      case 'tank': {
        const shellSA = Math.PI * f.tankD * f.tankH;
        const headsSA = 2 * (Math.PI * (f.tankD / 2) ** 2);
        return shellSA + headsSA;
      }
      default: return 0;
    }
  }, [shape, f]);

  const totalForShape = saPerItem * (f.qty || 1);
  const listTotal = list.reduce((s, it) => s + it.saPerItemM2 * it.qty, 0);

  const shapeInputs = () => {
    switch (shape) {
      case 'pipe': return <>
        <NField label="Outer Diameter" value={f.od} onChange={v=>setV('od',v)} suffix="mm" />
        <NField label="Length" value={f.length} onChange={v=>setV('length',v)} suffix="m" />
        <NField label="Quantity" value={f.qty} onChange={v=>setV('qty',v)} />
      </>;
      case 'elbow': return <>
        <NField label="Outer Diameter" value={f.od} onChange={v=>setV('od',v)} suffix="mm" />
        <NField label="Bend Radius (×D)" value={f.bendRadiusFactor} onChange={v=>setV('bendRadiusFactor',v)} step={0.1} />
        <NField label="Bend Angle" value={f.degrees} onChange={v=>setV('degrees',v)} suffix="°" />
        <NField label="Quantity" value={f.qty} onChange={v=>setV('qty',v)} />
      </>;
      case 'tee': return <>
        <NField label="Outer Diameter" value={f.od} onChange={v=>setV('od',v)} suffix="mm" />
        <NField label="Run Length" value={f.runLength} onChange={v=>setV('runLength',v)} suffix="m" />
        <NField label="Branch Length" value={f.branchLength} onChange={v=>setV('branchLength',v)} suffix="m" />
        <NField label="Quantity" value={f.qty} onChange={v=>setV('qty',v)} />
      </>;
      case 'reducer': return <>
        <NField label="Large OD" value={f.od1} onChange={v=>setV('od1',v)} suffix="mm" />
        <NField label="Small OD" value={f.od2} onChange={v=>setV('od2',v)} suffix="mm" />
        <NField label="Length" value={f.redLength} onChange={v=>setV('redLength',v)} suffix="m" />
        <NField label="Quantity" value={f.qty} onChange={v=>setV('qty',v)} />
      </>;
      case 'flange': return <>
        <NField label="Flange OD" value={f.flangeOd} onChange={v=>setV('flangeOd',v)} suffix="mm" />
        <NField label="Bore OD" value={f.boreOd} onChange={v=>setV('boreOd',v)} suffix="mm" />
        <NField label="Rim Width" value={f.rimWidth} onChange={v=>setV('rimWidth',v)} suffix="m" step={0.005} />
        <NField label="Quantity" value={f.qty} onChange={v=>setV('qty',v)} />
      </>;
      case 'valve': return <>
        <NField label="Nominal OD" value={f.od} onChange={v=>setV('od',v)} suffix="mm" />
        <NField label="Length Factor (×D)" value={f.valveLenFactor} onChange={v=>setV('valveLenFactor',v)} step={0.5} />
        <NField label="Quantity" value={f.qty} onChange={v=>setV('qty',v)} />
      </>;
      case 'ibeam': return <>
        <NField label="Depth" value={f.depth} onChange={v=>setV('depth',v)} suffix="mm" />
        <NField label="Flange Width" value={f.flangeWidth} onChange={v=>setV('flangeWidth',v)} suffix="mm" />
        <NField label="Length" value={f.beamLength} onChange={v=>setV('beamLength',v)} suffix="m" />
        <NField label="Quantity" value={f.qty} onChange={v=>setV('qty',v)} />
      </>;
      case 'uchannel': return <>
        <NField label="Depth" value={f.channelDepth} onChange={v=>setV('channelDepth',v)} suffix="mm" />
        <NField label="Width" value={f.channelWidth} onChange={v=>setV('channelWidth',v)} suffix="mm" />
        <NField label="Length" value={f.channelLength} onChange={v=>setV('channelLength',v)} suffix="m" />
        <NField label="Quantity" value={f.qty} onChange={v=>setV('qty',v)} />
      </>;
      case 'langle': return <>
        <NField label="Leg 1" value={f.leg1} onChange={v=>setV('leg1',v)} suffix="mm" />
        <NField label="Leg 2" value={f.leg2} onChange={v=>setV('leg2',v)} suffix="mm" />
        <NField label="Length" value={f.angleLength} onChange={v=>setV('angleLength',v)} suffix="m" />
        <NField label="Quantity" value={f.qty} onChange={v=>setV('qty',v)} />
      </>;
      case 'flatbar': return <>
        <NField label="Width" value={f.barWidth} onChange={v=>setV('barWidth',v)} suffix="mm" />
        <NField label="Thickness" value={f.barThickness} onChange={v=>setV('barThickness',v)} suffix="mm" />
        <NField label="Length" value={f.barLength} onChange={v=>setV('barLength',v)} suffix="m" />
        <NField label="Quantity" value={f.qty} onChange={v=>setV('qty',v)} />
      </>;
      case 'flatplate': return <>
        <NField label="Width" value={f.plateWidth} onChange={v=>setV('plateWidth',v)} suffix="m" />
        <NField label="Height" value={f.plateHeight} onChange={v=>setV('plateHeight',v)} suffix="m" />
        <NField label="Thickness" value={f.plateThickness} onChange={v=>setV('plateThickness',v)} suffix="m" step={0.005} />
        <NField label="Quantity" value={f.qty} onChange={v=>setV('qty',v)} />
      </>;
      case 'tank': return <>
        <NField label="Diameter" value={f.tankD} onChange={v=>setV('tankD',v)} suffix="m" />
        <NField label="Height" value={f.tankH} onChange={v=>setV('tankH',v)} suffix="m" />
        <NField label="Quantity" value={f.qty} onChange={v=>setV('qty',v)} />
      </>;
      default: return null;
    }
  };

  const addToList = () => {
    const shapeInfo = SHAPES.find(s => s.id === shape)!;
    setList(l => [...l, { id: Math.random().toString(36).slice(2,9), shape, label: shapeInfo.label, qty: f.qty || 1, saPerItemM2: saPerItem }]);
  };

  return (
    <div className="p-4 space-y-4 h-full overflow-y-auto max-w-6xl mx-auto">
      {/* Header */}
      <Card>
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-bold text-gray-800">Unit Converters & Surface Area Calculator</h2>
            <p className="text-xs text-gray-400 mt-0.5">Metric ↔ Imperial conversion tools for reference. Surface area results do not auto-populate project totals.</p>
          </div>
          <Button variant="ghost" size="xs" onClick={() => setShowRef(v => !v)}>{showRef ? 'Hide' : 'Show'} Quick Reference</Button>
        </div>
        {showRef && (
          <div className="mt-3 pt-3 border-t border-gray-100 grid grid-cols-2 md:grid-cols-4 gap-2 text-xs text-gray-500">
            <p>1 m = 3.2808 ft = 39.37 in</p>
            <p>1 mm = 0.03937 in = 1000 µm</p>
            <p>1 m² = 10.764 ft² = 1550 in²</p>
            <p>1 m³ = 35.315 ft³</p>
            <p>1 kg = 2.2046 lb</p>
            <p>1 L = 0.2642 US gal</p>
            <p>1 kg/m³ = 0.0624 lb/ft³</p>
            <p>1 µm = 0.03937 mil (thou)</p>
          </div>
        )}
      </Card>

      {/* Metric <-> Imperial converter */}
      <Card>
        <p className="text-xs font-semibold text-gray-700 mb-3">Metric ↔ Imperial Converter</p>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-4">
          <div className="space-y-3">
            <p className="text-xs font-semibold text-navy-600 uppercase tracking-wider">Length & DFT</p>
            <TwinField label="Length" unitA="mm" unitB="in" factor={0.0393701} valueA={lenMM} onChangeA={setLenMM} />
            <TwinField label="Coating Thickness (DFT)" unitA="µm" unitB="mil" factor={0.0393701} valueA={micron} onChangeA={setMicron} />
          </div>
          <div className="space-y-3">
            <p className="text-xs font-semibold text-navy-600 uppercase tracking-wider">Area & Surface</p>
            <TwinField label="Area" unitA="m²" unitB="ft²" factor={10.7639} valueA={areaM2} onChangeA={setAreaM2} />
            <TwinField label="Small Area" unitA="cm²" unitB="in²" factor={0.155} valueA={cm2} onChangeA={setCm2} />
          </div>
          <div className="space-y-3">
            <p className="text-xs font-semibold text-navy-600 uppercase tracking-wider">Volume & Weight</p>
            <TwinField label="Volume" unitA="m³" unitB="ft³" factor={35.3147} valueA={volM3} onChangeA={setVolM3} />
            <TwinField label="Weight" unitA="kg" unitB="lb" factor={2.20462} valueA={kg} onChangeA={setKg} />
          </div>
          <div className="space-y-3">
            <p className="text-xs font-semibold text-navy-600 uppercase tracking-wider">Density & Liquid</p>
            <TwinField label="Density" unitA="kg/m³" unitB="lb/ft³" factor={0.062428} valueA={kgm3} onChangeA={setKgm3} />
            <TwinField label="Liquid Volume" unitA="L" unitB="US gal" factor={0.264172} valueA={litres} onChangeA={setLitres} />
          </div>
        </div>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Shape selector + inputs */}
        <Card>
          <p className="text-xs font-semibold text-gray-700 mb-2">Select Shape</p>
          <div className="grid grid-cols-3 sm:grid-cols-4 gap-1.5 mb-4">
            {SHAPES.map(s => (
              <button key={s.id} onClick={() => setShape(s.id)}
                className={`flex flex-col items-center justify-center gap-1 py-2 rounded-lg border text-center transition-all
                  ${shape === s.id ? 'bg-navy-600 border-navy-600 text-white shadow-sm' : 'bg-gray-50 border-gray-100 text-gray-500 hover:border-gray-300'}`}>
                <span className="text-base leading-none">{s.icon}</span>
                <span className="text-[10px] leading-tight px-1">{s.label}</span>
              </button>
            ))}
          </div>

          <p className="text-xs font-semibold text-gray-700 mb-2">{SHAPES.find(s=>s.id===shape)?.label}</p>
          <div className="grid grid-cols-2 gap-3 mb-3">
            {shapeInputs()}
          </div>

          <Button variant="primary" size="sm" className="w-full" onClick={addToList}>+ Add to List</Button>
        </Card>

        {/* SA Results + Item list */}
        <div className="space-y-4">
          <Card>
            <p className="text-xs font-semibold text-gray-700 mb-2">SA Results <Badge color="navy" className="ml-1">{SHAPES.find(s=>s.id===shape)?.label}</Badge></p>
            <div className="bg-green-50 border border-green-100 rounded-xl p-4 text-center mb-3">
              <p className="text-xs text-green-600 mb-1">Surface Area per Item</p>
              <p className="text-2xl font-bold font-mono text-green-800">{saPerItem.toLocaleString('en-US',{minimumFractionDigits:3,maximumFractionDigits:3})} m²</p>
              {(f.qty||1) > 1 && <p className="text-xs text-green-600 mt-1">× {f.qty} = {totalForShape.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})} m² total</p>}
            </div>
            <div className="grid grid-cols-3 gap-1.5 text-center">
              <div className="bg-gray-50 rounded-lg p-1.5 border border-gray-100">
                <p className="text-xs text-gray-400">ft²</p>
                <p className="text-xs font-bold font-mono text-gray-700">{(saPerItem*10.7639).toFixed(2)}</p>
              </div>
              <div className="bg-gray-50 rounded-lg p-1.5 border border-gray-100">
                <p className="text-xs text-gray-400">in²</p>
                <p className="text-xs font-bold font-mono text-gray-700">{(saPerItem*1550.0031).toFixed(0)}</p>
              </div>
              <div className="bg-gray-50 rounded-lg p-1.5 border border-gray-100">
                <p className="text-xs text-gray-400">cm²</p>
                <p className="text-xs font-bold font-mono text-gray-700">{(saPerItem*10000).toFixed(0)}</p>
              </div>
            </div>
            <div className="mt-3 p-2 bg-amber-50 border border-amber-100 rounded-lg">
              <p className="text-xs text-amber-700">⚠ These results are for reference only and do not auto-populate project scope totals. Enter your scope area manually on each project page.</p>
            </div>
          </Card>

          <Card>
            <div className="flex items-center justify-between mb-2">
              <p className="text-xs font-semibold text-gray-700">Item List</p>
              {list.length > 0 && <Button variant="ghost" size="xs" onClick={() => setList([])}>Clear List</Button>}
            </div>
            {list.length === 0 ? (
              <p className="text-xs text-gray-300 text-center py-4">No items added. Calculate a shape and click "+ Add to List".</p>
            ) : (
              <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                {list.map(it => (
                  <div key={it.id} className="flex items-center justify-between gap-2 p-2 bg-gray-50 rounded-lg border border-gray-100">
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-gray-700 truncate">{it.label}</p>
                      <p className="text-xs text-gray-400">{it.qty} × {it.saPerItemM2.toFixed(3)} m²</p>
                    </div>
                    <div className="flex items-center gap-2 flex-shrink-0">
                      <p className="text-xs font-bold font-mono text-navy-700">{(it.qty*it.saPerItemM2).toFixed(2)} m²</p>
                      <button onClick={() => setList(l => l.filter(x=>x.id!==it.id))} className="p-0.5 text-gray-300 hover:text-red-500">
                        <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
            {list.length > 0 && (
              <>
                <Divider />
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold text-gray-700">TOTAL SA</p>
                  <p className="text-sm font-bold font-mono text-navy-800">{listTotal.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})} m² · {(listTotal*10.7639).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})} ft²</p>
                </div>
              </>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
};
