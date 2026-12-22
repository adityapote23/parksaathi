import { Capacitor } from '@capacitor/core';
import { Geolocation } from '@capacitor/geolocation';
import { Share } from '@capacitor/share';

export const isNativeApp = Capacitor.isNativePlatform();
export const hasBundledDemo = isNativeApp || import.meta.env.VITE_PARKZONE_LOCAL_APK === 'true';

export async function currentPosition(highAccuracy: boolean): Promise<{ latitude: number; longitude: number }> {
  const options = { enableHighAccuracy: highAccuracy, timeout: 12000 };
  if (isNativeApp) {
    const position = await Geolocation.getCurrentPosition(options);
    return position.coords;
  }

  if (!navigator.geolocation) throw new Error('Location is unavailable on this device.');
  return new Promise((resolve, reject) => navigator.geolocation.getCurrentPosition(
    position => resolve(position.coords),
    error => reject(new Error(error.code === error.PERMISSION_DENIED
      ? 'Allow location access in your browser to continue.'
      : 'Could not find your location. Try again.')),
    options,
  ));
}

export async function shareLocation(title: string, url: string): Promise<'shared' | 'copied'> {
  if (isNativeApp) {
    await Share.share({ title, url });
    return 'shared';
  }
  if (navigator.share) {
    await navigator.share({ title, url });
    return 'shared';
  }
  await navigator.clipboard.writeText(url);
  return 'copied';
}
