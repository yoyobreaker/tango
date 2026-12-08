import type {
  DeviceLayoutTier,
  DeviceProfileOverride,
  TopHardwareType,
} from '../types/vocab';

export interface DeviceProfile {
  isIOS: boolean;
  isIPhone: boolean;
  isMac: boolean;
  isDesktopLayout: boolean;
  isStandalonePWA: boolean;
  modelName: string;
  shortLabel: string;
  logicalWidth: number;
  logicalHeight: number;
  viewportWidth: number;
  viewportHeight: number;
  dpr: number;
  physicalWidth: number;
  physicalHeight: number;
  topHardware: TopHardwareType;
  hasHomeIndicator: boolean;
  detectedTier: DeviceLayoutTier;
  activeTier: DeviceLayoutTier;
  isOverridden: boolean;
}

export interface DeviceDetectionInput {
  userAgent: string;
  maxTouchPoints: number;
  screenWidth: number;
  screenHeight: number;
  innerWidth: number;
  innerHeight: number;
  devicePixelRatio: number;
  isStandalone: boolean;
}

interface IPhoneSpec {
  w: number;
  h: number;
  dpr: number;
  modelName: string;
  shortLabel: string;
  topHardware: TopHardwareType;
  hasHomeIndicator: boolean;
  tier: DeviceLayoutTier;
}

const IPHONE_SPECS: IPhoneSpec[] = [
  {
    w: 320,
    h: 568,
    dpr: 2,
    modelName: 'iPhone SE (1st gen) / 5s',
    shortLabel: 'iPhone SE 1',
    topHardware: 'classic',
    hasHomeIndicator: false,
    tier: 'compact',
  },
  {
    w: 375,
    h: 667,
    dpr: 2,
    modelName: 'iPhone SE (2nd/3rd gen) / 8 / 7',
    shortLabel: 'iPhone SE 3',
    topHardware: 'classic',
    hasHomeIndicator: false,
    tier: 'compact',
  },
  {
    w: 414,
    h: 736,
    dpr: 3,
    modelName: 'iPhone 8 Plus / 7 Plus',
    shortLabel: 'iPhone Plus',
    topHardware: 'classic',
    hasHomeIndicator: false,
    tier: 'standard',
  },
  {
    w: 375,
    h: 812,
    dpr: 3,
    modelName: 'iPhone 13 mini / 12 mini / 11 Pro / XS / X',
    shortLabel: 'iPhone mini / X',
    topHardware: 'notch',
    hasHomeIndicator: true,
    tier: 'mini',
  },
  {
    w: 414,
    h: 896,
    dpr: 2,
    modelName: 'iPhone 11 / XR',
    shortLabel: 'iPhone 11 / XR',
    topHardware: 'notch',
    hasHomeIndicator: true,
    tier: 'standard',
  },
  {
    w: 414,
    h: 896,
    dpr: 3,
    modelName: 'iPhone 11 Pro Max / XS Max',
    shortLabel: 'iPhone 11 Pro Max',
    topHardware: 'notch',
    hasHomeIndicator: true,
    tier: 'large',
  },
  {
    w: 390,
    h: 844,
    dpr: 3,
    modelName: 'iPhone 16e / 14 / 13 / 13 Pro / 12 / 12 Pro',
    shortLabel: 'iPhone 13/14',
    topHardware: 'notch',
    hasHomeIndicator: true,
    tier: 'standard',
  },
  {
    w: 393,
    h: 852,
    dpr: 3,
    modelName: 'iPhone 16 / 15 / 15 Pro / 14 Pro',
    shortLabel: 'iPhone 15/16',
    topHardware: 'dynamic-island',
    hasHomeIndicator: true,
    tier: 'standard',
  },
  {
    w: 402,
    h: 874,
    dpr: 3,
    modelName: 'iPhone 17 / 17 Pro / 16 Pro',
    shortLabel: 'iPhone 16/17 Pro',
    topHardware: 'dynamic-island',
    hasHomeIndicator: true,
    tier: 'standard',
  },
  {
    w: 420,
    h: 912,
    dpr: 3,
    modelName: 'iPhone Air',
    shortLabel: 'iPhone Air',
    topHardware: 'dynamic-island',
    hasHomeIndicator: true,
    tier: 'large',
  },
  {
    w: 428,
    h: 926,
    dpr: 3,
    modelName: 'iPhone 14 Plus / 13 Pro Max / 12 Pro Max',
    shortLabel: 'iPhone 14 Plus',
    topHardware: 'notch',
    hasHomeIndicator: true,
    tier: 'large',
  },
  {
    w: 430,
    h: 932,
    dpr: 3,
    modelName: 'iPhone 16 Plus / 15 Plus / 15 Pro Max / 14 Pro Max',
    shortLabel: 'iPhone Pro Max',
    topHardware: 'dynamic-island',
    hasHomeIndicator: true,
    tier: 'large',
  },
  {
    w: 440,
    h: 956,
    dpr: 3,
    modelName: 'iPhone 17 Pro Max / 16 Pro Max',
    shortLabel: 'iPhone 16/17 Pro Max',
    topHardware: 'dynamic-island',
    hasHomeIndicator: true,
    tier: 'large',
  },
];

export const TIER_LABELS: Record<
  DeviceLayoutTier,
  { title: string; subtitle: string; shellMaxW: number }
> = {
  compact: {
    title: 'SE 精巧',
    subtitle: '375×667 · 實體 Home 鍵',
    shellMaxW: 375,
  },
  mini: {
    title: 'Mini 窄版',
    subtitle: '375×812 · 瀏海高螢幕',
    shellMaxW: 390,
  },
  standard: {
    title: '標準 iPhone',
    subtitle: '390–402pt · 動態島／瀏海',
    shellMaxW: 410,
  },
  large: {
    title: 'Plus / Max 大螢幕',
    subtitle: '420–440pt · 寬敞排版',
    shellMaxW: 440,
  },
  desktop: {
    title: 'Mac / 桌面版',
    subtitle: '雙欄側邊欄・快捷鍵操作',
    shellMaxW: 1280,
  },
};

export const TOP_HARDWARE_LABELS: Record<TopHardwareType, string> = {
  classic: '實體 Home 鍵（無瀏海）',
  notch: '瀏海螢幕（Face ID）',
  'dynamic-island': '動態島（Dynamic Island）',
  none: '標準視窗',
};

const TIER_DEFAULT_WALLPAPER_DIMS: Record<
  DeviceLayoutTier,
  { w: number; h: number; dpr: number; pw: number; ph: number; hw: TopHardwareType }
> = {
  compact: { w: 375, h: 667, dpr: 2, pw: 750, ph: 1334, hw: 'classic' },
  mini: { w: 375, h: 812, dpr: 3, pw: 1125, ph: 2436, hw: 'notch' },
  standard: { w: 393, h: 852, dpr: 3, pw: 1179, ph: 2556, hw: 'dynamic-island' },
  large: { w: 430, h: 932, dpr: 3, pw: 1290, ph: 2796, hw: 'dynamic-island' },
  desktop: { w: 393, h: 852, dpr: 3, pw: 1179, ph: 2556, hw: 'none' },
};

function classifyTierByDimensions(width: number, height: number): DeviceLayoutTier {
  if (height <= 700 && width <= 390) return 'compact';
  if (width <= 380) return 'mini';
  if (width >= 420) return 'large';
  return 'standard';
}

export function detectDeviceProfile(
  input: DeviceDetectionInput,
  override: DeviceProfileOverride = 'auto'
): DeviceProfile {
  const ua = input.userAgent || '';
  const dpr = Math.max(1, Math.round(input.devicePixelRatio || 2));
  const portraitW = Math.round(Math.min(input.screenWidth || 393, input.screenHeight || 852));
  const portraitH = Math.round(Math.max(input.screenWidth || 393, input.screenHeight || 852));

  const isIPhoneUA = /iPhone|iPod/i.test(ua);
  const isIPad =
    /iPad/i.test(ua) || (/Macintosh/i.test(ua) && input.maxTouchPoints > 1);
  const isMac = /Macintosh|Mac OS X/i.test(ua) && !isIPhoneUA && !isIPad;
  const isIOS = isIPhoneUA || isIPad;
  const viewW = Math.round(input.innerWidth || portraitW);
  const viewH = Math.round(input.innerHeight || portraitH);

  if (isIPhoneUA) {
    const exactMatch =
      IPHONE_SPECS.find((s) => s.w === portraitW && s.h === portraitH && s.dpr === dpr) ??
      IPHONE_SPECS.find((s) => s.w === portraitW && s.h === portraitH);

    const detectedTier = exactMatch?.tier ?? classifyTierByDimensions(portraitW, portraitH);
    const activeTier = override === 'auto' ? detectedTier : override;
    const isOverridden = override !== 'auto';

    if (exactMatch) {
      const targetDims = isOverridden ? TIER_DEFAULT_WALLPAPER_DIMS[activeTier] : null;
      return {
        isIOS: true,
        isIPhone: true,
        isMac: false,
        isDesktopLayout: activeTier === 'desktop',
        isStandalonePWA: input.isStandalone,
        modelName: exactMatch.modelName,
        shortLabel: exactMatch.shortLabel,
        logicalWidth: exactMatch.w,
        logicalHeight: exactMatch.h,
        viewportWidth: viewW,
        viewportHeight: viewH,
        dpr: exactMatch.dpr,
        physicalWidth: targetDims ? targetDims.pw : exactMatch.w * exactMatch.dpr,
        physicalHeight: targetDims ? targetDims.ph : exactMatch.h * exactMatch.dpr,
        topHardware: exactMatch.topHardware,
        hasHomeIndicator: exactMatch.hasHomeIndicator,
        detectedTier,
        activeTier,
        isOverridden,
      };
    }

    const fallbackHw: TopHardwareType =
      portraitH <= 740 ? 'classic' : portraitW >= 393 && portraitH >= 850 ? 'dynamic-island' : 'notch';
    const targetDims = isOverridden ? TIER_DEFAULT_WALLPAPER_DIMS[activeTier] : null;

    return {
      isIOS: true,
      isIPhone: true,
      isMac: false,
      isDesktopLayout: activeTier === 'desktop',
      isStandalonePWA: input.isStandalone,
      modelName: `iPhone (${portraitW}×${portraitH})`,
      shortLabel: `iPhone ${portraitW}pt`,
      logicalWidth: portraitW,
      logicalHeight: portraitH,
      viewportWidth: viewW,
      viewportHeight: viewH,
      dpr,
      physicalWidth: targetDims ? targetDims.pw : portraitW * dpr,
      physicalHeight: targetDims ? targetDims.ph : portraitH * dpr,
      topHardware: fallbackHw,
      hasHomeIndicator: fallbackHw !== 'classic',
      detectedTier,
      activeTier,
      isOverridden,
    };
  }

  // Non-iPhone device (Mac / Desktop / iPad / Android)
  const isAndroid = /Android/i.test(ua);
  const detectedTier: DeviceLayoutTier =
    !isAndroid && viewW >= 900
      ? 'desktop'
      : viewW >= 768
        ? 'standard'
        : classifyTierByDimensions(viewW, viewH);
  const activeTier = override === 'auto' ? detectedTier : override;
  const isOverridden = override !== 'auto';
  const tierSpec = TIER_DEFAULT_WALLPAPER_DIMS[activeTier];

  const modelName = isIPad
    ? 'iPad（平板視窗）'
    : isAndroid
      ? 'Android 行動裝置'
      : isMac
        ? `Mac 電腦（視窗 ${viewW}×${viewH}）`
        : `桌面瀏覽器（視窗 ${viewW}×${viewH}）`;
  const shortLabel = isIPad ? 'iPad' : isAndroid ? 'Android' : isMac ? 'Mac 電腦' : '桌面版';

  return {
    isIOS,
    isIPhone: false,
    isMac,
    isDesktopLayout: activeTier === 'desktop',
    isStandalonePWA: input.isStandalone,
    modelName,
    shortLabel,
    logicalWidth: tierSpec.w,
    logicalHeight: tierSpec.h,
    viewportWidth: viewW,
    viewportHeight: viewH,
    dpr: tierSpec.dpr,
    physicalWidth: tierSpec.pw,
    physicalHeight: tierSpec.ph,
    topHardware: isOverridden ? tierSpec.hw : 'none',
    hasHomeIndicator: false,
    detectedTier,
    activeTier,
    isOverridden,
  };
}

export function getCurrentDeviceProfile(
  override: DeviceProfileOverride = 'auto'
): DeviceProfile {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return detectDeviceProfile(
      {
        userAgent: '',
        maxTouchPoints: 0,
        screenWidth: 393,
        screenHeight: 852,
        innerWidth: 393,
        innerHeight: 852,
        devicePixelRatio: 3,
        isStandalone: false,
      },
      override
    );
  }

  const navStandalone = Boolean((navigator as { standalone?: boolean }).standalone);
  const mqStandalone = Boolean(window.matchMedia?.('(display-mode: standalone)').matches);

  return detectDeviceProfile(
    {
      userAgent: navigator.userAgent || '',
      maxTouchPoints: navigator.maxTouchPoints || 0,
      screenWidth: window.screen?.width || window.innerWidth,
      screenHeight: window.screen?.height || window.innerHeight,
      innerWidth: window.innerWidth,
      innerHeight: window.innerHeight,
      devicePixelRatio: window.devicePixelRatio || 2,
      isStandalone: navStandalone || mqStandalone,
    },
    override
  );
}
