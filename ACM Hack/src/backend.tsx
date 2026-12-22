import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { createClient, type Session } from '@supabase/supabase-js';
import { categories, vehicles, destinations as builtInDestinations, type Facility, type Status, type Vehicle } from './data';

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
export const database = import.meta.env.MODE !== 'demo' && url && key ? createClient(url, key) : null;
type Destination = (typeof builtInDestinations)[number];
type ListingRow = { id: string; owner: string; approval: NonNullable<Facility['approval']>; verified_at: string | null; data: Omit<Facility, 'id' | 'owner' | 'approval' | 'verified'> };
type Role = 'owner' | 'admin' | 'visitor';
type Report = { id: string; listing_id: string; message: string; resolved: boolean };
type ReviewRow = { id: string; listing_id: string; author: string; stars: number; message: string };
const toFacility = (row: ListingRow): Facility => ({ ...row.data, id: row.id, owner: row.owner, approval: row.approval, verified: row.verified_at ? new Date(row.verified_at).toLocaleDateString() : undefined });

type OfflineDirectory = { facilities: Facility[]; destinations: Destination[] };
const directoryKey = 'parkzone-public-directory-v1';
function readDirectory(): OfflineDirectory | undefined {
  try { return database ? JSON.parse(localStorage.getItem(directoryKey) || 'null') ?? undefined : undefined; } catch { return undefined; }
}

export function usePublicListings() {
  const [cached] = useState(readDirectory);
  const [listings, setListings] = useState<Facility[]>((cached?.facilities ?? []).map(facility => ({ ...facility, status: 'Unknown' })));
  const [customDestinations, setDestinations] = useState<Destination[]>(cached?.destinations ?? []);
  const [notice, setNotice] = useState('');
  const refresh = useCallback(async () => {
    if (!database) return;
    setNotice('Loading community listings…');
    const [places, cities] = await Promise.all([
      database.from('listings').select('*').eq('approval', 'approved'),
      database.from('destinations').select('*'),
    ]);
    const cachedDirectory = readDirectory();
    const facilities: Facility[] = places.data
      ? (places.data as ListingRow[]).map(toFacility)
      : (cachedDirectory?.facilities ?? []).map(facility => ({ ...facility, status: 'Unknown' }));
    const destinations = cities.data
      ? (cities.data as Destination[]).filter(city => !builtInDestinations.some(existing => existing.id === city.id))
      : cachedDirectory?.destinations ?? [];
    setListings(facilities); setDestinations(destinations);
    if (!places.error && !cities.error) {
      try { localStorage.setItem(directoryKey, JSON.stringify({ facilities, destinations })); } catch { /* The directory still works online. */ }
      setNotice('');
    } else {
      setNotice(cachedDirectory
        ? 'Some community information is offline. Check availability before you travel.'
        : 'Community listings could not be loaded. Demo destinations are still available.');
    }
  }, []);
  useEffect(() => { void refresh(); }, [refresh]);
  return { listings, customDestinations, refresh, notice };
}

export function Portal({ destinations, onChange }: { destinations: Destination[]; onChange: () => void }) {
  const [session, setSession] = useState<Session | null>(null);
  const [role, setRole] = useState<Role>();
  const [records, setRecords] = useState<ListingRow[]>([]);
  const [reports, setReports] = useState<Report[]>([]);
  const [views, setViews] = useState(0);
  const [reviews, setReviews] = useState<ReviewRow[]>([]);
  const [owners, setOwners] = useState<Array<{ id: string; role: Role; owner_verified: boolean }>>([]);
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [draft, setDraft] = useState<ListingRow>();
  const [editing, setEditing] = useState(false);
  const [category, setCategory] = useState<Facility['category']>('Parking');
  useEffect(() => {
    if (!database) return;
    void database.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = database.auth.onAuthStateChange((_event, next) => { setSession(next); setRole(undefined); setEditing(false); });
    return () => data.subscription.unsubscribe();
  }, []);
  const load = useCallback(async () => {
    if (!database || !session) return;
    const { data: profile, error } = await database.from('profiles').select('role').eq('id', session.user.id).single();
    if (error) { setMessage(error.message); return; }
    setRole(profile.role as Role);
    let query = database.from('listings').select('*');
    if (profile.role !== 'admin') query = query.eq('owner', session.user.id);
    const [listingResponse, reportResponse, reviewResponse, ownerResponse, viewResponse] = await Promise.all([
      query.order('created_at', { ascending: false }),
      profile.role === 'admin' ? database.from('reports').select('*').order('created_at', { ascending: false }) : Promise.resolve(null),
      database.from('reviews').select('*').order('created_at', { ascending: false }),
      profile.role === 'admin' ? database.from('profiles').select('id,role,owner_verified').eq('role', 'owner') : Promise.resolve(null),
      database.from('listing_views').select('id', { count: 'exact', head: true }),
    ]);
    if (listingResponse.data) setRecords(listingResponse.data as ListingRow[]);
    if (reportResponse?.data) setReports(reportResponse.data);
    if (ownerResponse?.data) setOwners(ownerResponse.data);
    if (viewResponse.count !== null) setViews(viewResponse.count);
    const owned = new Set(listingResponse.data?.map(item => item.id));
    if (reviewResponse.data) setReviews(reviewResponse.data.filter(item => owned.has(item.listing_id)));
    if (listingResponse.error || reportResponse?.error || reviewResponse.error || ownerResponse?.error) setMessage('Some dashboard data could not be loaded.');
  }, [session]);
  useEffect(() => { void load(); }, [load]);
  if (!database) return <div><p className="muted">Connect a Supabase project using the settings in the README to enable secure owner and admin access.</p><p className="muted">Visitor browsing, demo reservations and saved places are available in this preview.</p></div>;

  async function authenticate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!database) return;
    setBusy(true); setMessage('');
    try {
      const data = new FormData(event.currentTarget);
      const credentials = { email: String(data.get('email')).trim(), password: String(data.get('password')) };
      const response = authMode === 'register'
        ? await database.auth.signUp({ ...credentials, options: { data: { requested_role: 'owner' } } })
        : await database.auth.signInWithPassword(credentials);
      if (response.error) throw response.error;
      if (authMode === 'register' && !response.data.session) setMessage('Check your email to confirm registration.');
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Authentication failed.'); }
    finally { setBusy(false); }
  }
  async function mutate(action: () => PromiseLike<{ error: { message: string } | null }>, success: string) {
    setBusy(true); setMessage('');
    try {
      const result = await action();
      if (result.error) { setMessage(result.error.message); return false; }
      setMessage(success); await load(); onChange(); return true;
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Could not save changes.'); return false; }
    finally { setBusy(false); }
  }
  function edit(row?: ListingRow) { setDraft(row); setCategory(row?.data.category ?? 'Parking'); setEditing(true); }
  async function saveListing(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!database || !session) return;
    const client = database;
    const form = new FormData(event.currentTarget);
    const number = (name: string) => Number(form.get(name));
    const string = (name: string) => String(form.get(name) ?? '').trim();
    const total = category === 'Parking' ? number('capacity') : 0;
    const available = category === 'Parking' ? number('available') : 0;
    if (available > total) { setMessage('Available spaces must be within total capacity.'); return; }
    const prices: Partial<Record<Vehicle, number>> = {};
    if (category === 'Parking') {
      vehicles.forEach(vehicle => { if (string(vehicle)) prices[vehicle] = number(vehicle); });
      if (!Object.keys(prices).length) { setMessage('Enter a price for at least one supported vehicle.'); return; }
    }
    const city = destinations.find(item => item.id === string('destination'));
    if (!city || !string('name') || !string('area') || !string('hours')) { setMessage('Enter a name, area, hours and destination.'); return; }
    let image = draft?.data.image;
    const file = form.get('photo');
    const listingId = draft?.id ?? crypto.randomUUID();
    if (file instanceof File && file.size) {
      if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size > 5_000_000) { setMessage('Choose a JPEG, PNG or WebP image smaller than 5 MB.'); return; }
      setBusy(true);
      const path = session.user.id + '/' + listingId + '/' + crypto.randomUUID() + '.' + file.type.split('/')[1];
      const upload = await client.storage.from('facility-photos').upload(path, file);
      if (upload.error) { setMessage(upload.error.message); setBusy(false); return; }
      image = client.storage.from('facility-photos').getPublicUrl(path).data.publicUrl;
    }
    const data: ListingRow['data'] = {
      destination: city.id, category, name: string('name'), area: string('area'), lat: number('lat'), lng: number('lng'),
      position: [Math.min(90, Math.max(10, 47 + (number('lng') - city.lng) / .00017)), Math.min(90, Math.max(10, 49 - (number('lat') - city.lat) / .00015))],
      distance: number('distance'), rating: draft?.data.rating ?? 0, prices, hours: string('hours'),
      status: string('status') as Status, capacity: total, available, accessible: form.has('accessible'), image, contact: string('contact'),
    };
    if (await mutate(() => draft ? client.from('listings').update({ data }).eq('id', draft.id) : client.from('listings').insert({ id: listingId, owner: session.user.id, data }), 'Listing saved.')) setEditing(false);
  }
  async function manageDestination(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!database) return;
    const client = database;
    const data = new FormData(event.currentTarget);
    const name = String(data.get('name')).trim();
    const temple = String(data.get('temple')).trim();
    const id = name.toLowerCase().normalize('NFKC').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '');
    if (!id || !temple || builtInDestinations.some(item => item.id === id)) { setMessage('Enter a distinct destination name and temple.'); return; }
    await mutate(() => client.from('destinations').upsert({ id, name, temple, lat: Number(data.get('lat')), lng: Number(data.get('lng')) }), 'Destination saved.');
  }
  const client = database;
  if (!session) return <form onSubmit={authenticate}><p className="muted">{authMode === 'login' ? 'Sign in with your facility or admin account.' : 'Create a facility owner account.'}</p><label className="field">Email<input type="email" name="email" autoComplete="email" required/></label><label className="field">Password<input type="password" name="password" autoComplete={authMode === 'login' ? 'current-password' : 'new-password'} minLength={8} required/></label>
    {message && <p role="status" className="portal-error">{message}</p>}<div className="action-row"><button className="primary-button" type="submit" disabled={busy}>{authMode === 'login' ? 'Sign in' : 'Register'}</button><button className="ghost-button" type="button" onClick={() => { setAuthMode(authMode === 'login' ? 'register' : 'login'); setMessage(''); }}>{authMode === 'login' ? 'Register as owner' : 'Back to sign in'}</button></div></form>;
  const capacity = records.reduce((sum, row) => sum + row.data.capacity, 0);
  const available = records.reduce((sum, row) => sum + row.data.available, 0);
  const counts = [capacity, available, capacity - available, reviews.length, views];
  return <div>
    <div className="action-row"><strong>{role === 'admin' ? 'Admin dashboard' : role === 'owner' ? 'Owner dashboard' : role ? 'Visitor account' : 'Loading account…'}</strong><button className="ghost-button" onClick={async () => { const result = await client.auth.signOut(); if (result.error) setMessage(result.error.message); else { setRecords([]); setMessage(''); } }}>Sign out</button></div>
    {message && <p className="muted" role="status">{message}</p>}
    {(role === 'owner' || role === 'admin') && <>
      <div className="portal-section portal-stats">{['Total capacity', 'Available spaces', 'Occupied spaces', 'Visitor reviews', 'Listing views'].map((label, index) => <div key={label}>{label}<strong>{counts[index]}</strong></div>)}</div>
      <section className="portal-section"><h3>Facility management</h3>{role === 'owner' && <button className="primary-button" onClick={() => edit()}>Add facility</button>}
        {records.length === 0 && <p className="muted">No facility listings yet.</p>}
        {records.map(row => <div className="booking-row" key={row.id}><div><strong>{row.data.name}</strong><p>{row.approval} · {row.data.status} · {row.data.available}/{row.data.capacity} spaces</p></div><div className="action-row">
          {role === 'owner' ? <><button className="ghost-button" onClick={() => edit(row)}>Edit</button><button className="ghost-button" disabled={busy} onClick={() => mutate(() => client.from('listings').update({ data: { ...row.data, status: row.data.status === 'Closed' ? row.data.available ? 'Available' : 'Full' : 'Closed' } }).eq('id', row.id), 'Availability updated.')}>{row.data.status === 'Closed' ? 'Reopen' : 'Close'}</button></> :
            <><button className="ghost-button" disabled={busy || row.approval === 'approved' || !owners.find(owner => owner.id === row.owner)?.owner_verified} onClick={() => mutate(() => client.from('listings').update({ approval: 'approved', verified_at: new Date().toISOString() }).eq('id', row.id), 'Listing verified and approved.')}>Verify and approve</button><button className="ghost-button" disabled={busy || row.approval === 'rejected'} onClick={() => mutate(() => client.from('listings').update({ approval: 'rejected', verified_at: null }).eq('id', row.id), 'Listing removed from public results.')}>Unpublish</button></>}
        </div></div>)}
      </section>
      {editing && <form className="portal-section" onSubmit={saveListing} key={draft?.id ?? 'create'}><h3>{draft ? 'Edit facility' : 'Register facility'}</h3><div className="portal-fields">
        <label className="field">Name<input name="name" required maxLength={120} defaultValue={draft?.data.name}/></label>
        <label className="field">Area<input name="area" required maxLength={120} defaultValue={draft?.data.area}/></label>
        <label className="field">Destination<select name="destination" defaultValue={draft?.data.destination}>{destinations.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
        <label className="field">Category<select value={category} onChange={event => setCategory(event.target.value as Facility['category'])}>{categories.filter(item => ['Parking', 'Rest Areas', 'Food'].includes(item)).map(item => <option key={item}>{item}</option>)}</select></label>
        <label className="field">Latitude<input name="lat" type="number" step="any" min="-90" max="90" required defaultValue={draft?.data.lat}/></label>
        <label className="field">Longitude<input name="lng" type="number" step="any" min="-180" max="180" required defaultValue={draft?.data.lng}/></label>
        <label className="field">Walking distance (m)<input name="distance" type="number" min="0" max="100000" required defaultValue={draft?.data.distance}/></label>
        <label className="field">Opening hours<input name="hours" required placeholder="06:00 – 22:00" maxLength={120} defaultValue={draft?.data.hours}/></label>
        <label className="field">Contact phone<input name="contact" type="tel" maxLength={40} defaultValue={draft?.data.contact}/></label>
        <label className="field">Availability<select name="status" defaultValue={draft?.data.status ?? 'Unknown'}>{['Available', 'Full', 'Closed', 'Unknown'].map(item => <option key={item}>{item}</option>)}</select></label>
        <label className="field">Facility photo<input name="photo" type="file" accept="image/jpeg,image/png,image/webp"/></label>
        {category === 'Parking' && <><label className="field">Capacity<input name="capacity" type="number" min="0" required defaultValue={draft?.data.capacity ?? 0}/></label><label className="field">Available spaces<input name="available" type="number" min="0" required defaultValue={draft?.data.available ?? 0}/></label>{vehicles.map(vehicle => <label className="field" key={vehicle}>{vehicle} price (₹/hour)<input type="number" name={vehicle} min="0" max="99999" placeholder="Unsupported" defaultValue={draft?.data.prices[vehicle]}/></label>)}</>}
      </div><label className="check-field"><input name="accessible" type="checkbox" defaultChecked={draft?.data.accessible}/> Accessible entry</label><div className="action-row"><button className="primary-button" disabled={busy}>Save facility</button><button className="ghost-button" type="button" onClick={() => setEditing(false)}>Cancel</button></div></form>}
      <section className="portal-section"><h3>Visitor reviews</h3>{reviews.length ? reviews.map(review => <div className="review" key={review.id}><b>{review.author}</b> · {review.stars}/5<p>{review.message}</p></div>) : <p className="muted">No visitor reviews yet.</p>}</section>
    </>}
    {role === 'admin' && <>
      <section className="portal-section"><h3>Owner verification</h3>{owners.length ? owners.map(owner => <div className="booking-row" key={owner.id}><span>{owner.id}</span><button className="ghost-button" disabled={busy || owner.owner_verified} onClick={() => mutate(() => client.from('profiles').update({ owner_verified: true }).eq('id', owner.id), 'Owner verified.')}>{owner.owner_verified ? 'Verified' : 'Verify owner'}</button></div>) : <p className="muted">No owner registrations yet.</p>}</section>
      <section className="portal-section"><h3>Reported information</h3>{reports.length ? reports.map(report => <div className="booking-row" key={report.id}><div><strong>{records.find(row => row.id === report.listing_id)?.data.name ?? 'Listing'}</strong><p>{report.message}</p></div><button className="ghost-button" disabled={busy || report.resolved} onClick={() => mutate(() => client.from('reports').update({ resolved: true }).eq('id', report.id), 'Report resolved.')}>{report.resolved ? 'Resolved' : 'Resolve'}</button></div>) : <p className="muted">No reports.</p>}</section>
      <form className="portal-section" onSubmit={manageDestination}><h3>Manage destinations</h3><div className="portal-fields">
        <label className="field">Destination<input name="name" required maxLength={100}/></label><label className="field">Temple<input name="temple" required maxLength={120}/></label><label className="field">Latitude<input name="lat" type="number" step="any" min="-90" max="90" required/></label><label className="field">Longitude<input name="lng" type="number" step="any" min="-180" max="180" required/></label>
      </div><button className="primary-button" disabled={busy}>Save destination</button></form>
    </>}
  </div>;
}
