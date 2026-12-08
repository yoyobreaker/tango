import { useEffect, useState } from 'react';
import type { DeviceProfileOverride } from '../types/vocab';
import { getCurrentDeviceProfile, type DeviceProfile } from '../utils/deviceProfile';

export function useDeviceProfile(override: DeviceProfileOverride = 'auto'): DeviceProfile {
  const [profile, setProfile] = useState<DeviceProfile>(() =>
    getCurrentDeviceProfile(override)
  );

  useEffect(() => {
    const sync = () => {
      const next = getCurrentDeviceProfile(override);
      setProfile(next);
      if (typeof document !== 'undefined') {
        const root = document.documentElement;
        root.dataset.deviceTier = next.activeTier;
        root.dataset.topHardware = next.topHardware;
        root.dataset.isIphone = next.isIPhone ? 'true' : 'false';
        root.dataset.layoutMode = next.isDesktopLayout ? 'desktop' : 'mobile';
      }
    };

    sync();

    window.addEventListener('resize', sync);
    window.addEventListener('orientationchange', sync);
    const mq = window.matchMedia?.('(display-mode: standalone)');
    mq?.addEventListener?.('change', sync);

    return () => {
      window.removeEventListener('resize', sync);
      window.removeEventListener('orientationchange', sync);
      mq?.removeEventListener?.('change', sync);
    };
  }, [override]);

  return profile;
}
