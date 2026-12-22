export const destinations = [
  { id: 'pandharpur', name: 'Pandharpur', temple: 'Vitthal Rukmini Mandir', lat: 17.6795, lng: 75.3337 },
  { id: 'akkalkot', name: 'Akkalkot', temple: 'Swami Samarth Mandir', lat: 17.5221, lng: 76.2067 },
  { id: 'tuljapur', name: 'Tuljapur', temple: 'Tulja Bhavani Mandir', lat: 18.0111, lng: 76.0697 },
];
export const categories = ['Parking', 'Rest Areas', 'Food', 'Washrooms', 'Drinking Water', 'Medical'] as const;
export const vehicles = ['Car', 'Bike', 'Tempo Traveller', 'Bus'] as const;
export type Category = (typeof categories)[number];
export type Vehicle = (typeof vehicles)[number];
export type Status = 'Available' | 'Full' | 'Closed' | 'Unknown';
export type Facility = {
  id: string; destination: string; name: string; category: Category; area: string;
  lat: number; lng: number; position: [number, number]; distance: number; rating: number;
  prices: Partial<Record<Vehicle, number>>; status: Status; capacity: number; available: number;
  hours: string; accessible: boolean; image?: string; contact?: string;
  verified?: string; approval?: 'pending' | 'approved' | 'rejected'; owner?: string;
};
const specs: Array<[string, Category, string, number, number, [number, number], Status, number, number, boolean]> = [
  ['Chandrabhaga Ghat Parking', 'Parking', 'Near Chandrabhaga Ghat', 350, 4.6, [65, 42], 'Available', 40, 18, true],
  ['Bhakti Marg Parking', 'Parking', 'Bhakti Marg', 600, 4.4, [26, 56], 'Available', 70, 32, false],
  ['Vitthal Visitor Parking', 'Parking', 'Temple Road', 500, 4.5, [30, 31], 'Full', 48, 0, true],
  ['Station Road Parking', 'Parking', 'Station Road', 850, 4.2, [48, 73], 'Available', 100, 25, true],
  ['East Gate Parking', 'Parking', 'East Gate Road', 930, 4.0, [79, 70], 'Unknown', 35, 0, false],
  ['Pilgrim Rest Centre', 'Rest Areas', 'Temple Road', 420, 4.1, [48, 59], 'Available', 0, 0, true],
  ['Prasad Dining Hall', 'Food', 'Temple Market', 240, 4.3, [56, 31], 'Available', 0, 0, true],
  ['Public Washrooms', 'Washrooms', 'Temple Road', 310, 4.0, [34, 65], 'Available', 0, 0, true],
  ['Drinking Water Point', 'Drinking Water', 'Temple Market', 220, 4.2, [57, 55], 'Available', 0, 0, true],
  ['Pilgrim First Aid Centre', 'Medical', 'Main Road', 520, 4.5, [35, 43], 'Available', 0, 0, true],
];
export const sampleFacilities: Facility[] = destinations.flatMap((destination, city) => specs.map(([name, category, area, distance, rating, position, status, capacity, available, accessible], i) => {
  const fee = ([0, 0, 20, 30, 40][i] ?? 0);
  return {
    id: destination.id + '-' + i, destination: destination.id,
    name: city && i === 0 ? destination.name + ' Temple Parking' : city && i === 2 ? 'Mandir Visitor Parking' : name,
    category, area: city && i === 0 ? 'Temple precinct' : area, distance, rating, position, status, capacity, available, accessible,
    lat: destination.lat + (49 - position[1]) * .00015,
    lng: destination.lng + (47 - position[0]) * -.00017,
    prices: category === 'Parking' ? { Car: fee, Bike: fee ? fee - 10 : 0, ...(i !== 0 ? { 'Tempo Traveller': fee ? fee + 20 : 0, Bus: fee ? fee + 40 : 0 } : {}) } : {},
    hours: i === 0 || i === 3 ? 'Open 24 hours' : '06:00 – 22:00',
    image: category === 'Parking' ? '/images/parking.jpg' : undefined,
  };
}));
export const walking = (distance: number) => Math.max(1, Math.ceil(distance / 75));
export const distanceLabel = (distance: number) => distance >= 1000 ? (distance / 1000).toFixed(1) + ' km' : distance + ' m';
export const directions = (lat: number, lng: number) => 'https://www.google.com/maps/dir/?api=1&destination=' + lat + ',' + lng;
export const getPrice = (facility: Facility, vehicle: Vehicle) => facility.prices[vehicle] ?? 0;
export const demoImage = (facility: Facility) => facility.image || '/images/river-temple.jpg';
