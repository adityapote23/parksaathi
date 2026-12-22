import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Accessibility, ArrowDownWideNarrow, ArrowRight, Bike, Bookmark, BusFront, CarFront, Check, ChevronDown, ChevronRight, CircleHelp, Clock3, Compass, Droplets, Footprints, Globe2, HeartPulse, House, Info, LocateFixed, Map, MapPin, Navigation, Search, Share2, SlidersHorizontal, Star, Toilet, UserRound, Utensils, X, LayoutList, Van, SquareParking, Flag } from 'lucide-react';
import { categories, destinations, demoImage, directions, distanceLabel, getPrice, sampleFacilities, vehicles, walking, type Category, type Facility, type Status, type Vehicle } from './data';
import { MapPanel } from './MapPanel';
import { Portal, database, usePublicListings } from './backend';
import { currentPosition, hasBundledDemo, shareLocation } from './platform';

const categoryIcons = [SquareParking, House, Utensils, Toilet, Droplets, HeartPulse];
const vehicleIcons = [CarFront, Bike, Van, BusFront];
const nav = ['Explore', 'Saved', 'My Vehicle', 'Profile'] as const;
const navIcons = [Compass, Bookmark, CarFront, UserRound];
type Page = (typeof nav)[number];
type Language = 'English' | 'हिन्दी' | 'मराठी';
const translations = {
  English: { nav, categories, hero: 'Park easy. Travel peacefully.', description: 'Find convenient parking and essential stops near Maharashtra’s sacred destinations.', search: 'Where are you travelling?', nearby: 'Nearby Parking', type: 'Choose vehicle', nearbyFacilities: 'Nearby Facilities', map: 'Parking Map' },
  हिन्दी: { nav: ['खोजें', 'सहेजे गए', 'मेरा वाहन', 'प्रोफ़ाइल'], categories: ['पार्किंग', 'विश्राम स्थल', 'भोजन', 'शौचालय', 'पीने का पानी', 'चिकित्सा'], hero: 'आसान पार्किंग, सुकून भरी यात्रा', description: 'महाराष्ट्र के तीर्थस्थलों के पास पार्किंग और ज़रूरी सुविधाएँ खोजें।', search: 'आप कहाँ जा रहे हैं?', nearby: 'आसपास की पार्किंग', type: 'वाहन चुनें', nearbyFacilities: 'आसपास की सुविधाएँ', map: 'पार्किंग मानचित्र' },
  मराठी: { nav: ['शोधा', 'जतन केलेले', 'माझे वाहन', 'प्रोफाइल'], categories: ['पार्किंग', 'विश्रांती स्थळे', 'भोजन', 'स्वच्छतागृहे', 'पिण्याचे पाणी', 'वैद्यकीय मदत'], hero: 'सोपी पार्किंग, निवांत यात्रा', description: 'महाराष्ट्रातील तीर्थक्षेत्रांजवळ पार्किंग आणि आवश्यक सुविधा शोधा.', search: 'तुम्ही कुठे जात आहात?', nearby: 'जवळचे पार्किंग', type: 'वाहन निवडा', nearbyFacilities: 'जवळच्या सुविधा', map: 'पार्किंग नकाशा' },
};
const sortOptions = ['Recommended', 'Distance', 'Price', 'Rating', 'Availability'] as const;
const statusRank: Record<Status, number> = { Available: 0, Unknown: 1, Full: 2, Closed: 3 };
type Review = { name: string; stars: number; note: string };
type Booking = { id: string; name: string; slot: string; hours: number; total: number; date: string };
type ParkedVehicle = { lat: number; lng: number; savedAt: string };
type ModalType = 'filters' | 'booking' | 'portal' | 'install' | null;

function useStored<T,>(key: string, fallback: T) {
  const [value, setValue] = useState<T>(() => {
    try { return JSON.parse(localStorage.getItem('parkzone-' + key) || 'null') ?? fallback; } catch { return fallback; }
  });
  useEffect(() => { try { localStorage.setItem('parkzone-' + key, JSON.stringify(value)); } catch { /* Browsing remains available. */ } }, [key, value]);
  return [value, setValue] as const;
}
function Dialog({ children, title, close, large = false }: { children: ReactNode; title: string; close: () => void; large?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => { ref.current?.showModal(); }, []);
  return <dialog ref={ref} aria-labelledby={titleId} className={large ? 'dialog dialog-wide' : 'dialog'} onCancel={event => { event.preventDefault(); close(); }} onClick={event => { if (event.target === event.currentTarget) close(); }}>
    <div className="dialog-body"><div className="dialog-header"><h2 id={titleId}>{title}</h2><button type="button" aria-label="Close dialog" className="icon-button" onClick={close}><X size={20}/></button></div>{children}</div>
  </dialog>;
}
function Brand({ onClick }: { onClick: () => void }) {
  return <button className="brand" onClick={onClick} aria-label="ParkZone home"><span><MapPin size={21} strokeWidth={2.6}/><b>P</b></span>Park<span className="brand-accent">Zone</span></button>;
}
function FacilityCard({ facility, vehicle, saved, open, toggle, highlighted }: { facility: Facility; vehicle: Vehicle; saved: boolean; open: () => void; toggle: () => void; highlighted?: boolean }) {
  const price = getPrice(facility, vehicle);
  return <article className={'facility-card ' + (highlighted ? 'facility-highlight' : '')}>
    <div className="card-top"><button className={'card-photo ' + (facility.id.endsWith('-2') ? 'photo-alt' : '')} onClick={open} aria-label={'View ' + facility.name}><img src={demoImage(facility)} alt="" /></button>
      <div className="card-name"><button onClick={open}>{facility.name}</button><span><MapPin size={13}/>{facility.area}</span><span className="card-rating"><Star size={13} fill="currentColor"/><b>{facility.rating ? facility.rating.toFixed(1) : 'New'}</b><span>·</span><Footprints size={13}/>{distanceLabel(facility.distance)} · {walking(facility.distance)} min</span></div>
      <button className={'save-button ' + (saved ? 'is-saved' : '')} aria-label={(saved ? 'Remove saved ' : 'Save ') + facility.name} aria-pressed={saved} onClick={toggle}><Bookmark size={18} fill={saved ? 'currentColor' : 'none'}/></button>
    </div>
    <div className="card-footer"><div className="card-tags">{facility.category === 'Parking' && <span className={'pill ' + (price ? 'price-paid' : 'price-free')}>{price ? '₹' + price + '/hr' : 'Free'}</span>}<span className={'pill state-' + facility.status.toLowerCase()}><i/>{facility.status}</span></div><button className="details-link" onClick={open}>View details <ChevronRight size={16}/></button></div>
  </article>;
}

export default function App() {
  const [page, setPage] = useState<Page>('Explore');
  const [destinationId, setDestinationId] = useState(destinations[0].id);
  const [vehicle, setVehicle] = useStored<Vehicle>('vehicle', 'Car');
  const [language, setLanguage] = useStored<Language>('language', 'English');
  const [saved, setSaved] = useStored<string[]>('saved', []);
  const [parked, setParked] = useStored<ParkedVehicle | null>('parked', null);
  const [bookings, setBookings] = useStored<Booking[]>('bookings', []);
  const [reviews, setReviews] = useStored<Record<string, Review[]>>('reviews', {});
  const [recent, setRecent] = useStored<string[]>('recent', []);
  const [reports, setReports] = useStored<Array<{ facility: string; message: string }>>('reports', []);
  const [category, setCategory] = useState<Category>('Parking');
  const [search, setSearch] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [sort, setSort] = useState<(typeof sortOptions)[number]>('Recommended');
  const [distance, setDistance] = useState(3000);
  const [accessible, setAccessible] = useState(false);
  const [openOnly, setOpenOnly] = useState(false);
  const [mapView, setMapView] = useState(true);
  const [selected, setSelected] = useState<Facility>();
  const [modal, setModal] = useState<ModalType>(null);
  const [toast, setToast] = useState('');
  const [locating, setLocating] = useState(false);
  const [hours, setHours] = useState(2);
  const [slot, setSlot] = useState('');
  const [detailForm, setDetailForm] = useState<'review' | 'report' | 'availability'>();
  const [publishedReviews, setPublishedReviews] = useState<Review[]>([]);
  const [languageOpen, setLanguageOpen] = useState(false);
  const [vehicleOpen, setVehicleOpen] = useState(false);
  const searchRef = useRef<HTMLFormElement>(null);
  const resultsRef = useRef<HTMLElement>(null);
  const { listings, customDestinations, refresh, notice } = usePublicListings();
  const allDestinations = [...destinations, ...customDestinations];
  const destination = allDestinations.find(item => item.id === destinationId) ?? destinations[0];
  const t = translations[language];
  const allFacilities = [...sampleFacilities, ...listings];
  const savedFacilities = allFacilities.filter(facility => saved.includes(facility.id));
  const searchMatches = allDestinations.filter(item => (item.name + ' ' + item.temple).toLowerCase().includes(search.trim().toLowerCase()));
  const filtered = allFacilities.filter(item => item.destination === destination.id && item.category === category &&
    (item.category !== 'Parking' || vehicle in item.prices) && item.distance <= distance &&
    (!accessible || item.accessible) && (!openOnly || item.status === 'Available'));
  filtered.sort((a, b) => {
    if (sort === 'Distance') return a.distance - b.distance;
    if (sort === 'Price') return getPrice(a, vehicle) - getPrice(b, vehicle) || a.distance - b.distance;
    if (sort === 'Rating') return b.rating - a.rating || a.distance - b.distance;
    if (sort === 'Availability') return statusRank[a.status] - statusRank[b.status] || b.available - a.available;
    return getPrice(a, vehicle) - getPrice(b, vehicle) || a.distance - b.distance;
  });
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(''), 3400);
    return () => clearTimeout(timer);
  }, [toast]);
  useEffect(() => {
    document.documentElement.lang = language === 'मराठी' ? 'mr' : language === 'हिन्दी' ? 'hi' : 'en';
  }, [language]);
  useEffect(() => {
    const dismiss = (event: PointerEvent) => {
      const element = event.target as HTMLElement;
      if (!searchRef.current?.contains(element)) setSearchOpen(false);
      if (!element.closest('.language-selector')) setLanguageOpen(false);
      if (!element.closest('.vehicle-selector')) setVehicleOpen(false);
    };
    document.addEventListener('pointerdown', dismiss);
    return () => document.removeEventListener('pointerdown', dismiss);
  }, []);

  function moveToPage(next: Page) { setPage(next); setSearchOpen(false); window.scrollTo({ top: 0, behavior: 'smooth' }); }
  function chooseDestination(id: string, scroll = false) {
    setDestinationId(id); setSearch(''); setSearchOpen(false); setPage('Explore');
    setRecent(items => [id, ...items.filter(item => item !== id)].slice(0, 5));
    if (scroll && window.innerWidth < 780) requestAnimationFrame(() => resultsRef.current?.scrollIntoView({ behavior: 'smooth' }));
  }
  function setFavorite(facility: Facility) {
    setSaved(items => items.includes(facility.id) ? items.filter(id => id !== facility.id) : [...items, facility.id]);
  }
  async function loadReviews(facilityId: string) {
    if (!database) return;
    const { data } = await database.from('reviews').select('author,stars,message').eq('listing_id', facilityId).order('created_at', { ascending: false }).limit(30);
    if (data) setPublishedReviews(data.map(review => ({ name: review.author, stars: review.stars, note: review.message })));
  }
  useEffect(() => {
    setPublishedReviews([]);
    if (!database || !selected?.owner) return;
    const client = database;
    const targetId = selected.id;
    let active = true;
    void client.from('reviews').select('author,stars,message').eq('listing_id', targetId).order('created_at', { ascending: false }).limit(30).then(({ data }) => {
      if (active && data) setPublishedReviews(data.map(review => ({ name: review.author, stars: review.stars, note: review.message })));
    });
    const viewKey = 'parkzone-view-' + targetId;
    try {
      if (!sessionStorage.getItem(viewKey)) {
        sessionStorage.setItem(viewKey, 'yes');
        void client.from('listing_views').insert({ listing_id: targetId }).then(() => undefined);
      }
    } catch { /* Listing details work without session storage. */ }
    return () => { active = false; };
  }, [selected]);
  function openFacility(facility: Facility) { setModal(null); setSelected(facility); setDetailForm(undefined); setHours(2); setSlot(''); }
  function closeDetail() { setSelected(undefined); setDetailForm(undefined); setModal(null); }
  async function locate(saveVehicle: boolean) {
    setLocating(true);
    try {
      const { latitude, longitude } = await currentPosition(saveVehicle);
      if (saveVehicle) {
        setParked({ lat: latitude, lng: longitude, savedAt: new Date().toISOString() });
        setToast('Vehicle location saved.');
      } else {
        const nearest = [...allDestinations].sort((a, b) =>
          Math.hypot(a.lat - latitude, a.lng - longitude) - Math.hypot(b.lat - latitude, b.lng - longitude))[0];
        chooseDestination(nearest.id);
        setToast(nearest.name + ' is your nearest supported destination.');
      }
    } catch (error) {
      setToast(error instanceof Error ? error.message : 'Could not find your location. Try again.');
    } finally {
      setLocating(false);
    }
  }
  async function shareCoordinates(name: string, lat: number, lng: number) {
    try {
      if (await shareLocation(name, directions(lat, lng)) === 'copied') setToast('Location link copied.');
    } catch (error) {
      if (error instanceof Error && (error.name === 'AbortError' || /cancel/i.test(error.message))) return;
      setToast('Copy the link from Get directions to share this location.');
    }
  }
  async function submitDetail(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected || !detailForm) return;
    const form = new FormData(event.currentTarget);
    const notes = String(form.get('note') || '').trim();
    const message = detailForm === 'availability' ? 'Visitor observed ' + String(form.get('status')) + (notes ? ': ' + notes : '.') : notes;
    if (!message) return;
    const entry = { name: String(form.get('name') || 'Visitor').trim() || 'Visitor', stars: Number(form.get('stars') || 5), note: message };
    if (database && selected.owner) {
      const result = detailForm === 'review' ? await database.from('reviews').insert({ listing_id: selected.id, author: entry.name, stars: entry.stars, message }) : await database.from('reports').insert({ listing_id: selected.id, message });
      if (result.error) { setToast(result.error.message); return; }
    }
    if (detailForm === 'review') {
      if (database && selected.owner) await loadReviews(selected.id);
      else setReviews(items => ({ ...items, [selected.id]: [...(items[selected.id] || []), entry] }));
    } else setReports(items => [...items, { facility: selected.id, message }]);
    setToast(detailForm === 'review' ? 'Review submitted.' : detailForm === 'availability' ? 'Availability report submitted.' : 'Report submitted.');
    setDetailForm(undefined);
  }
  function confirmBooking() {
    if (!selected || !slot || bookings.some(item => item.id === selected.id && item.slot === slot)) return;
    setBookings(items => [...items, { id: selected.id, name: selected.name, slot, hours, total: getPrice(selected, vehicle) * hours, date: new Date().toISOString() }]);
    closeDetail(); moveToPage('My Vehicle'); setToast('Demo reservation saved.');
  }

  return <>
    <header className="site-header"><div className="header-inner">
      <Brand onClick={() => moveToPage('Explore')}/>
      <nav className="desktop-nav" aria-label="Main navigation">{nav.map((label, index) => { const Icon = navIcons[index]; return <button key={label} className={page === label ? 'nav-active' : ''} aria-current={page === label ? 'page' : undefined} onClick={() => moveToPage(label)}><Icon size={17}/>{t.nav[index]}</button>; })}</nav>
      <div className="header-actions"><div className="language-selector"><button className="language-button" aria-label={'Language: ' + language} onClick={() => setLanguageOpen(!languageOpen)} aria-expanded={languageOpen}><Globe2 size={17}/><span>{language === 'English' ? 'EN' : language === 'हिन्दी' ? 'HI' : 'MR'}</span><ChevronDown size={13}/></button>
      {languageOpen && <div className="dropdown language-menu">{(['English', 'हिन्दी', 'मराठी'] as Language[]).map(item => <button key={item} onClick={() => { setLanguage(item); setLanguageOpen(false); }}>{item}{language === item && <Check size={15}/>}</button>)}</div>}</div>
      </div>
    </div></header>

    <main className="main-wrap">
      {page === 'Explore' ? <>
        <section className="hero" aria-label="Find a pilgrimage destination"><div className="hero-content"><p className="hero-kicker"><MapPin size={14}/> PILGRIMAGE PARKING</p>
          <h1>{t.hero}</h1><p className="hero-description">{t.description}</p>
          <form className="search-box" ref={searchRef} onSubmit={event => { event.preventDefault(); if (searchMatches[0]) chooseDestination(searchMatches[0].id, true); else setSearchOpen(true); }}>
            <Search size={20}/><input type="search" aria-label={t.search} placeholder={t.search} value={search} onFocus={() => setSearchOpen(true)} onChange={event => { setSearch(event.target.value); setSearchOpen(true); }} onKeyDown={event => { if (event.key === 'Escape') setSearchOpen(false); }}/>
            <button type="button" aria-label="Use current location" className="gps-button" onClick={() => locate(false)} disabled={locating}><LocateFixed size={19}/></button><button type="submit" className="search-submit">Search <ArrowRight size={16}/></button>
            {searchOpen && <div className="dropdown search-results" aria-label="Destination suggestions">
              <p>{search ? 'Matching destinations' : recent.length ? 'Recent and popular destinations' : 'Popular destinations'}</p>
              {searchMatches.length ? [...searchMatches].sort((a, b) => !search ? Number(recent.includes(b.id)) - Number(recent.includes(a.id)) : 0).map(item => <button type="button" key={item.id} onClick={() => chooseDestination(item.id, true)}><MapPin size={17}/><span><b>{item.name}</b><small>{item.temple}</small></span><ArrowRight size={15}/></button>) : <div className="search-empty">No destinations found.</div>}
            </div>}
          </form>
        </div></section>

        <div className="destination-row"><div className="destination-options"><span className="destination-label">Popular destinations</span>{allDestinations.map(item => <button type="button" key={item.id} className={item.id === destination.id ? 'destination-active' : ''} aria-pressed={item.id === destination.id} onClick={() => chooseDestination(item.id)}><MapPin size={14}/>{item.name}</button>)}</div></div>
        <section className="filter-row" aria-label="Facility filters">
          <div className="category-list">{categories.map((item, index) => { const Icon = categoryIcons[index]; return <button key={item} className={category === item ? 'category-active' : ''} aria-pressed={category === item} onClick={() => setCategory(item)}><Icon size={18}/>{t.categories[index]}</button>; })}</div>
          <div className="vehicle-selector"><button className="vehicle-button" onClick={() => setVehicleOpen(!vehicleOpen)} aria-expanded={vehicleOpen} aria-label={t.type + ': ' + vehicle}>{(() => { const Icon = vehicleIcons[vehicles.indexOf(vehicle)]; return <Icon size={19}/>; })()}<span>{vehicle}</span><ChevronDown size={15}/></button>
          {vehicleOpen && <div className="dropdown vehicle-menu">{vehicles.map((item, index) => { const Icon = vehicleIcons[index]; return <button key={item} onClick={() => { setVehicle(item); setVehicleOpen(false); }}><Icon size={17}/>{item}{vehicle === item && <Check size={15}/>}</button>; })}</div>}</div>
        </section>

        <section className="explorer" ref={resultsRef}>
          <div className="explorer-head"><div><div className="location-line"><MapPin size={15}/>{destination.name}, Maharashtra</div><h2>{category === 'Parking' ? t.nearby : t.nearbyFacilities}</h2><p>{filtered.length} {filtered.length === 1 ? 'place' : 'places'} near {destination.temple}</p></div>
          <div className="result-controls"><div className="view-switch" aria-label="Results view"><button className={mapView ? 'view-active' : ''} aria-pressed={mapView} onClick={() => setMapView(true)}><Map size={16}/> Map</button><button className={!mapView ? 'view-active' : ''} aria-pressed={!mapView} onClick={() => setMapView(false)}><LayoutList size={16}/> List</button></div>
          <button className={'filter-button ' + (accessible || openOnly || distance !== 3000 ? 'filter-active' : '')} onClick={() => setModal('filters')}><SlidersHorizontal size={17}/> <span>Filters</span></button></div></div>
          {notice && <p role="status" className="muted">{notice}</p>}
          <div className={'results-layout ' + (!mapView ? 'list-layout' : '')}>
            <div className="result-list">
              <div className="sort-row"><span>{sort === 'Recommended' && category === 'Parking' ? 'Free options first' : category}</span><label><ArrowDownWideNarrow size={15}/><select aria-label="Sort results" value={sort} onChange={event => setSort(event.target.value as typeof sort)}>{sortOptions.map(item => <option key={item}>{item}</option>)}</select></label></div>
              <div className="cards">{filtered.length ? filtered.map(facility => <FacilityCard key={facility.id} facility={facility} vehicle={vehicle} saved={saved.includes(facility.id)} open={() => openFacility(facility)} toggle={() => setFavorite(facility)}/>) : <div className="empty"><MapPin size={26}/><h3>No places match these filters</h3><button onClick={() => { setDistance(3000); setAccessible(false); setOpenOnly(false); setVehicle('Car'); }}>Reset filters</button></div>}</div>
            </div>
            {mapView && <MapPanel key={destination.id} destination={destination} facilities={filtered} vehicle={vehicle} selected={selected?.id} onSelect={openFacility}/>}
          </div>
          <p className="demo-note"><Info size={15}/> Demo map and sample listings. Prices, coordinates and availability are illustrative.</p>
        </section>
      </> : <section className="secondary-page">
        {page === 'Saved' && <><p className="location-line"><Bookmark size={16}/> YOUR COLLECTION</p><h1>Saved places</h1><p>Keep parking and facilities handy for your next visit.</p><div className="secondary-grid">{savedFacilities.map(facility => <FacilityCard key={facility.id} facility={facility} vehicle={vehicle} saved open={() => openFacility(facility)} toggle={() => setFavorite(facility)}/>)}</div>{!savedFacilities.length && <div className="empty"><Bookmark size={30}/><h3>No saved places yet</h3><button className="primary-button" onClick={() => moveToPage('Explore')}>Explore destinations</button></div>}</>}
        {page === 'My Vehicle' && <><p className="location-line"><CarFront size={17}/> VEHICLE TOOLS</p><h1>My Vehicle</h1><p>Save where you parked and manage your demo reservations.</p><div className="secondary-grid"><article className="simple-card"><h2>Vehicle type</h2><div className="vehicle-options">{vehicles.map((item, index) => { const Icon = vehicleIcons[index]; return <button key={item} className={vehicle === item ? 'selected-option' : ''} aria-pressed={vehicle === item} onClick={() => setVehicle(item)}><Icon size={19}/>{item}</button>; })}</div></article>
        <article className="simple-card"><h2>Saved vehicle location</h2>{parked ? <><p>Saved {new Date(parked.savedAt).toLocaleString()}</p><p>{parked.lat.toFixed(5)}, {parked.lng.toFixed(5)}</p><div className="action-row"><a className="primary-button" target="_blank" rel="noreferrer" href={directions(parked.lat, parked.lng)}>Get directions</a><button className="ghost-button" onClick={() => shareCoordinates('My vehicle', parked.lat, parked.lng)}><Share2 size={16}/> Share</button><button className="ghost-button" onClick={() => setParked(null)}>Clear</button></div></> : <><p>Save your current GPS position to find your vehicle later.</p><button className="primary-button" disabled={locating} onClick={() => locate(true)}><LocateFixed size={17}/>{locating ? 'Locating…' : 'Save my vehicle'}</button></>}</article></div>
        <article className="simple-card bookings"><h2>Demo reservations</h2>{!bookings.length ? <p>No reservations yet.</p> : bookings.map(item => <div className="booking-row" key={item.date}><div><strong>{item.name}</strong><p>Slot {item.slot} · {item.hours} hr · ₹{item.total}</p></div><button className="ghost-button" onClick={() => setBookings(items => items.filter(booking => booking.date !== item.date))}>Cancel</button></div>)}</article></>}
        {page === 'Profile' && <><p className="location-line"><UserRound size={16}/> SETTINGS</p><h1>Profile</h1><p>Manage your preferences or access the facility portal.</p><div className="secondary-grid"><article className="simple-card"><h2>Language</h2><label className="field">App language<select value={language} onChange={event => setLanguage(event.target.value as Language)}>{['English', 'हिन्दी', 'मराठी'].map(item => <option key={item}>{item}</option>)}</select></label></article><article className="simple-card"><h2>Facility portal</h2><p>Manage facility listings or open the administration dashboard with your account.</p><button className="primary-button" onClick={() => setModal('portal')}>Open portal <ArrowRight size={16}/></button></article><article className="simple-card"><h2>Recent destinations</h2>{recent.length ? recent.map(id => <button className="recent-link" key={id} onClick={() => chooseDestination(id)}><MapPin size={16}/>{allDestinations.find(item => item.id === id)?.name ?? id}<ChevronRight size={16}/></button>) : <p>Destinations you explore will appear here.</p>}</article><article className="simple-card"><h2>Offline destinations</h2><p>Keep the demo available offline. Street maps need a connection.</p><div className="action-row">{!hasBundledDemo && <button className="primary-button" onClick={() => setModal('install')}>Install ParkZone</button>}<button className="ghost-button" onClick={async () => {
          if (hasBundledDemo) { setToast('Demo destinations are bundled for offline use.'); return; }
          try { if (!('serviceWorker' in navigator)) throw new Error(); const registration = await navigator.serviceWorker.getRegistration(); if (!registration?.active) throw new Error(); const worker = registration.active; const channel = new MessageChannel(); channel.port1.onmessage = event => setToast(event.data ? 'Demo destinations are ready offline.' : 'Download failed. Try again online.'); worker.postMessage('cache-app', [channel.port2]); } catch { setToast('Offline download is available in the production preview.'); }
        }}>{hasBundledDemo ? 'Check offline availability' : 'Download offline data'}</button></div></article></div></>}
      </section>}
    </main>
    <footer className="site-footer"><span>ParkZone</span><span>Pilgrimage parking and local facilities</span></footer>
    <nav className="mobile-nav" aria-label="Main navigation">{nav.map((label, index) => { const Icon = navIcons[index]; return <button key={label} className={page === label ? 'nav-active' : ''} aria-current={page === label ? 'page' : undefined} onClick={() => moveToPage(label)}><Icon size={20}/>{t.nav[index]}</button>; })}</nav>

    {modal === 'filters' && <Dialog title="Filter places" close={() => setModal(null)}><label className="field">Maximum walking distance<select value={distance} onChange={event => setDistance(Number(event.target.value))}><option value={3000}>Any distance</option><option value={300}>300 m</option><option value={500}>500 m</option><option value={1000}>1 km</option><option value={2000}>2 km</option></select></label><label className="check-field"><input type="checkbox" checked={accessible} onChange={event => setAccessible(event.target.checked)}/><Accessibility size={17}/> Accessible facilities only</label><label className="check-field"><input type="checkbox" checked={openOnly} onChange={event => setOpenOnly(event.target.checked)}/> Available places only</label><div className="action-row"><button className="ghost-button" onClick={() => { setDistance(3000); setAccessible(false); setOpenOnly(false); }}>Reset</button><button className="primary-button" onClick={() => setModal(null)}>Show {filtered.length} places</button></div></Dialog>}
    {modal === 'install' && <Dialog title="Install ParkZone" close={() => setModal(null)}>
      <div className="install-guide">
        <p className="muted">Open the published ParkZone site in your phone’s browser to add it to the Home Screen.</p>
        <p><strong>Android</strong> Open Chrome’s menu and tap <b>Install app</b> or <b>Add to Home screen</b>.</p>
        <p><strong>iPhone</strong> In Safari, tap <b>Share</b>, then <b>Add to Home Screen</b>.</p>
      </div>
    </Dialog>}
    {modal === 'portal' && <Dialog title="Facility portal" close={() => { setModal(null); refresh(); }} large><Portal destinations={allDestinations} onChange={refresh}/></Dialog>}
    {selected && modal !== 'booking' && <Dialog title={selected.name} close={closeDetail}>
      <img className="detail-photo" src={demoImage(selected)} alt="Illustrative facility view"/>
      <div className="detail-caption"><span>{selected.owner ? 'Facility listing' : 'Demo listing · Illustrative image'}</span><button className={'save-button ' + (saved.includes(selected.id) ? 'is-saved' : '')} aria-label={saved.includes(selected.id) ? 'Remove saved place' : 'Save place'} onClick={() => setFavorite(selected)}><Bookmark size={18} fill={saved.includes(selected.id) ? 'currentColor' : 'none'}/></button></div>
      <p className="muted detail-area"><MapPin size={16}/> {selected.area} · {distanceLabel(selected.distance)} from temple · {walking(selected.distance)} min walk</p>
      <div className="detail-facts"><div><Clock3 size={17}/><span>Hours<strong>{selected.hours}</strong></span></div><div><SquareParking size={17}/><span>Status<strong>{selected.status}{selected.category === 'Parking' && selected.status === 'Available' ? ' · ' + selected.available + ' spaces' : ''}</strong></span></div>
      {selected.category === 'Parking' && <div><CarFront size={17}/><span>Vehicles<strong>{Object.keys(selected.prices).join(', ')}</strong></span></div>}<div><Star size={17}/><span>Rating<strong>{selected.rating || 'No rating yet'}</strong></span></div><div><Info size={17}/><span>Last verified<strong>{selected.verified || 'Unverified'}</strong></span></div><div><CircleHelp size={17}/><span>Contact<strong>{selected.contact ? <a href={'tel:' + selected.contact}>{selected.contact}</a> : 'Unavailable'}</strong></span></div></div>
      {selected.category === 'Parking' && <label className="field calculator">Parking estimate for {vehicle}<span><input type="number" min="1" max="24" value={hours} onChange={event => setHours(Math.max(1, Math.min(24, Number(event.target.value))))} aria-label="Parking duration in hours"/> hr <strong>{vehicle in selected.prices ? '₹' + getPrice(selected, vehicle) * hours : 'Vehicle unsupported'}</strong></span></label>}
      {selected.category === 'Parking' && selected.status === 'Full' && <div className="alternative"><strong>Alternative parking</strong>{allFacilities.filter(item => item.destination === selected.destination && item.category === 'Parking' && item.status === 'Available' && vehicle in item.prices).slice(0, 2).map(item => <button className="recent-link" key={item.id} onClick={() => openFacility(item)}>{item.name}<ChevronRight size={16}/></button>)}</div>}
      <div className="action-row"><a className="primary-button" href={directions(selected.lat, selected.lng)} target="_blank" rel="noreferrer"><Navigation size={16}/> Get directions</a><button className="ghost-button" onClick={() => shareCoordinates(selected.name, selected.lat, selected.lng)}><Share2 size={16}/> Share</button>
      {selected.category === 'Parking' && !selected.owner && selected.status === 'Available' && vehicle in selected.prices && <button className="ghost-button" onClick={() => setModal('booking')}>Choose slot <ArrowRight size={16}/></button>}</div>
      <div className="feedback"><h3>Reviews</h3>{(selected.owner ? publishedReviews : reviews[selected.id] || []).map((review, index) => <div className="review" key={index}><b>{review.name}</b> <span>★ {review.stars}/5</span><p>{review.note}</p></div>)}{!(selected.owner ? publishedReviews.length : reviews[selected.id]?.length) && <p className="muted">No recent visitor reviews.</p>}
      <div className="action-row"><button className="text-button" onClick={() => setDetailForm('review')}>Write a review</button><button className="text-button" onClick={() => setDetailForm('report')}><Flag size={14}/> Report information</button>{selected.category === 'Parking' && <button className="text-button" onClick={() => setDetailForm('availability')}>Share availability</button>}</div>
      {detailForm && <form onSubmit={submitDetail} className="feedback-form">{detailForm === 'review' && <><label className="field">Name<input name="name" placeholder="Visitor" maxLength={80}/></label><label className="field">Rating<select name="stars">{[5, 4, 3, 2, 1].map(value => <option key={value}>{value}</option>)}</select></label></>}{detailForm === 'availability' && <label className="field">Observed availability<select name="status"><option>Available</option><option>Full</option><option>Closed</option><option>Unknown</option></select></label>}<label className="field">{detailForm === 'review' ? 'Your review' : detailForm === 'availability' ? 'Optional notes' : 'What needs correcting?'}<textarea name="note" required={detailForm !== 'availability'} maxLength={detailForm === 'availability' ? 950 : 1000}/></label><button className="primary-button" type="submit">Submit {detailForm}</button></form>}</div>
    </Dialog>}
    {selected && modal === 'booking' && <Dialog title="Choose a parking slot" close={() => { setModal(null); setSlot(''); }}><p className="muted">{selected.name} · Demo reservation</p>
      <div className="slot-legend"><span><i/> Available</span><span><i/> Occupied</span><span><i/> Selected</span></div>
      <div className="slots">{Array.from({ length: 16 }, (_, index) => { const label = 'A-' + String(index + 1).padStart(2, '0'); const occupied = index % 3 === 0 || bookings.some(item => item.id === selected.id && item.slot === label); return <button key={label} aria-pressed={slot === label} className={slot === label ? 'chosen-slot' : ''} disabled={occupied} onClick={() => setSlot(label)}>{occupied ? <CarFront size={21}/> : slot === label ? <Check size={21}/> : <SquareParking size={20}/>}<span>{label}</span></button>; })}</div>
      <div className="booking-total"><span>{hours} hr · Sample price</span><strong>₹{getPrice(selected, vehicle) * hours}</strong></div><button className="primary-button full-button" disabled={!slot} onClick={confirmBooking}>Confirm demo reservation <ArrowRight size={17}/></button>
    </Dialog>}
    {toast && <div role="status" className="toast"><Info size={18}/>{toast}</div>}
  </>;
}
