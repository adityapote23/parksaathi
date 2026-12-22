import { useEffect, useRef, useState } from 'react';
import { Crosshair, Droplets, HeartPulse, House, Layers2, Minus, Plus, Toilet, Utensils, Landmark } from 'lucide-react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { destinations, getPrice, type Facility, type Vehicle } from './data';

const W = 860, H = 490;
function drawMap(context: CanvasRenderingContext2D, town: string, temple: string) {
  const ctx = context;
  ctx.fillStyle = '#edf0e8';
  ctx.fillRect(0, 0, W, H);
  let seed = 25 + town.length;
  const random = () => { seed = (seed * 16807) % 2147483647; return (seed % 1000) / 1000; };
  for (let row = -2; row < 15; row++) {
    for (let col = -2; col < 28; col++) {
      const x = col * 29 + (row % 3) * 6 + random() * 7, y = row * 36 + random() * 12;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate((x > 460 ? .15 : -.2) + (random() - .5) * .3);
      ctx.fillStyle = ['#e4e8df', '#e8e8db', '#e1e5da', '#e7eadf'][Math.floor(random() * 4)];
      if (random() > .18) ctx.fillRect(0, 0, 12 + random() * 16, 9 + random() * 17);
      ctx.restore();
    }
  }
  const fill = (path: string, color: string) => { ctx.fillStyle = color; ctx.fill(new Path2D(path)); };
  const line = (path: string, color: string, width: number) => {
    ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.stroke(new Path2D(path));
  };
  fill('M0 0 H172 L150 83 L63 118 L0 109 Z', '#d9e8d0');
  fill('M595 0 H860 V103 L799 120 L750 62 L646 76 Z', '#dce9d3');
  fill('M0 305 L75 285 L141 324 L134 387 L72 420 L0 416 Z', '#d7e7cf');
  fill('M657 346 L737 320 L790 366 L764 421 L681 453 L630 411 Z', '#dce9d3');
  fill('M224 379 L294 367 L330 420 L287 490 H189 Z', '#dee9d8');
  fill('M465 187 L503 161 L540 182 L530 229 L478 231 Z', '#d6e5cf');
  const major = [
    'M-20 392 C104 374 149 314 231 294 S394 282 449 221 S554 139 590 104 S629 33 668 -15',
    'M-20 131 C68 167 146 180 222 160 S366 104 425 108 S515 128 576 151 S757 176 875 95',
    'M145 -20 C127 64 167 143 215 206 S287 330 332 397 S364 450 387 505',
    'M334 -20 C316 47 327 105 357 154 S421 250 412 304 S390 385 447 437 L503 506',
    'M-20 267 C87 222 149 231 223 226 S338 199 397 211 S544 243 610 218 S719 188 880 227',
    'M-15 469 C91 458 202 432 277 397 S435 353 504 358 S671 395 742 464 L800 503',
  ];
  for (let i = 0; i < 12; i++) {
    const x = 12 + i * 73;
    line(`M${x} -5 Q${x - 50} 93 ${x + 12} 173 T${x + 41} 330 T${x + 85} 510`, '#f9faf6', 4);
  }
  for (let i = 0; i < 12; i++) {
    const y = 12 + i * 43;
    line(`M-10 ${y} Q125 ${y + 41} 265 ${y - 2} T510 ${y + 9} T880 ${y - 23}`, '#fafbf7', 4);
  }
  major.forEach(path => { line(path, '#e0e4d9', 11); line(path, '#fffefa', 8); });
  line(major[0], '#fff4d9', 5);
  line(major[1], '#fff4d9', 5);
  const river = town === 'Pandharpur';
  if (river) {
    const water = 'M806 -50 C715 24 742 104 670 145 S543 153 562 222 S672 265 624 331 S517 386 547 455 S631 518 668 541';
    line(water, '#cce5dd', 76);
    line(water, '#b8dde0', 62);
    line(water, '#bce2e4', 36);
    line('M510 240 Q552 232 604 240 L673 253', '#e4e6d8', 10);
    line('M510 240 Q552 232 604 240 L673 253', '#fff7e9', 6);
  }
  const label = (name: string, x: number, y: number, size = 11, color = '#687469') => {
    ctx.fillStyle = color; ctx.font = `600 ${size}px system-ui`; ctx.textAlign = 'center'; ctx.fillText(name, x, y);
  };
  label(town, 274, 215, 18, '#526159');
  label(temple, 408, 277, 11, '#6d6247');
  label('Temple Road', 254, 116);
  label('Bhakti Marg', 172, 343);
  label('Station Road', 364, 422);
  label(river ? 'Chandrabhaga River' : 'Town Market', 712, 172, 12, river ? '#46848b' : '#687469');
  label(river ? 'Chandrabhaga Ghat' : 'Temple Precinct', 642, 267, 11);
  label('Mahadwar', 380, 178, 10);
  label('Pilgrim Market', 113, 231, 10);
  label('East Gate Road', 743, 307, 11);
  label('North Entrance', 450, 105, 10);
}

type Props = { destination: typeof destinations[number]; facilities: Facility[]; vehicle: Vehicle; selected?: string; onSelect: (facility: Facility) => void };
const markerColor = (facility: Facility, vehicle: Vehicle) => facility.category === 'Parking' ? getPrice(facility, vehicle) ? '#3373be' : '#238059' : ({ Food: '#ca742d', 'Rest Areas': '#8455ac', Medical: '#c65653', Washrooms: '#536b80', 'Drinking Water': '#38889a' })[facility.category];
const markerIcons = { 'Rest Areas': House, Food: Utensils, Washrooms: Toilet, 'Drinking Water': Droplets, Medical: HeartPulse };
export function MapPanel({ destination, facilities, vehicle, selected, onSelect }: Props) {
  const [zoom, setZoom] = useState(1);
  const [street, setStreet] = useState(false);
  const [tileError, setTileError] = useState(false);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const drag = useRef<{ x: number; y: number; startX: number; startY: number } | null>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const mapContainer = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const markers = useRef<L.LayerGroup | null>(null);
  useEffect(() => {
    const context = canvas.current?.getContext('2d');
    if (context) drawMap(context, destination.name, destination.temple);
  }, [destination, street]);
  useEffect(() => {
    if (!street || !mapContainer.current) return;
    const instance = L.map(mapContainer.current, { zoomControl: false }).setView([destination.lat, destination.lng], 15);
    const tileLayer = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' });
    tileLayer.on('tileerror', () => setTileError(true));
    tileLayer.on('tileload', () => setTileError(false));
    tileLayer.addTo(instance);
    map.current = instance;
    markers.current = L.layerGroup().addTo(instance);
    return () => { instance.remove(); map.current = null; markers.current = null; };
  }, [street, destination]);
  useEffect(() => {
    if (!markers.current) return;
    markers.current.clearLayers();
    const temple = L.circleMarker([destination.lat, destination.lng], { radius: 8, color: '#fff', fillColor: '#b97b3b', fillOpacity: 1, weight: 2 });
    temple.bindTooltip(destination.temple).addTo(markers.current);
    facilities.forEach(facility => {
      const label = document.createElement('span');
      label.textContent = facility.name;
      const pin = L.circleMarker([facility.lat, facility.lng], { color: '#fff', fillColor: markerColor(facility, vehicle), fillOpacity: 1, radius: selected === facility.id ? 12 : 10, weight: 2 });
      pin.bindTooltip(label).on('click', () => onSelect(facility)).addTo(markers.current!);
    });
  }, [street, destination, facilities, vehicle, selected, onSelect]);
  const adjust = (step: number) => street ? map.current?.setZoom((map.current?.getZoom() ?? 15) + step) : setZoom(value => Math.min(2.5, Math.max(1, value + step * .25)));
  const recenter = () => { setZoom(1); setOffset({ x: 0, y: 0 }); map.current?.setView([destination.lat, destination.lng], 15); };
  return <div className="map-shell">
    {street ? <div className="street-map" ref={mapContainer} /> : <div className="map-pan" onPointerDown={event => {
      if ((event.target as HTMLElement).closest('button')) return;
      drag.current = { x: event.clientX, y: event.clientY, startX: offset.x, startY: offset.y };
      event.currentTarget.setPointerCapture(event.pointerId);
    }} onPointerMove={event => {
      if (!drag.current) return;
      const limit = 50 + (zoom - 1) * 130;
      setOffset({ x: Math.min(limit, Math.max(-limit, drag.current.startX + event.clientX - drag.current.x)), y: Math.min(limit, Math.max(-limit, drag.current.startY + event.clientY - drag.current.y)) });
    }} onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }}>
      <div className="map-content" style={{ transform: `translate(${offset.x}px, ${offset.y}px) scale(${zoom})` }}>
        <canvas ref={canvas} width={W} height={H} aria-hidden="true" />
        <div className="temple-pin" style={{ left: '47%', top: '49%' }} title={destination.temple}><Landmark size={17} /></div>
        {facilities.map(facility => {
          const Icon = facility.category === 'Parking' ? null : markerIcons[facility.category];
          return <button type="button" key={facility.id} title={facility.name} aria-label={facility.name + ' on map'} className={'map-pin ' + (selected === facility.id ? 'map-pin-active' : '')} style={{ left: facility.position[0] + '%', top: facility.position[1] + '%', background: markerColor(facility, vehicle) }} onClick={() => onSelect(facility)}>
            {Icon ? <Icon size={15} /> : 'P'}
          </button>;
        })}
      </div>
    </div>}
    <button type="button" className="layer-button" aria-pressed={street} onClick={() => { setStreet(!street); setTileError(false); }}><Layers2 size={16}/>{street ? 'Demo map' : 'Street map'}</button>
    <div className="map-controls"><button aria-label="Zoom in" onClick={() => adjust(1)}><Plus size={19}/></button><button aria-label="Zoom out" onClick={() => adjust(-1)}><Minus size={19}/></button><button aria-label="Recenter map" onClick={recenter}><Crosshair size={17}/></button></div>
    {street && tileError && <div className="map-error">Map tiles unavailable. <button onClick={() => setStreet(false)}>Open demo map</button></div>}
    {!street && <span className="map-credit">Illustrative map</span>}
    <div className="map-key"><span><i className="key-free"/>Free parking</span><span><i className="key-paid"/>Paid parking</span><span><i className="key-temple"/>Temple</span></div>
  </div>;
}
