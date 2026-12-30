import React from 'react';
import { MonitorDown } from 'lucide-react';
import { usePWAInstall, useOnlineStatus } from '../hooks/usePWAInstall';

interface WindowsInstallButtonProps {
  onOpenWindowsSetup: () => void;
  variant?: 'header' | 'portal';
}

export const WindowsInstallButton: React.FC<WindowsInstallButtonProps> = ({
  onOpenWindowsSetup,
  variant = 'header',
}) => {
  const { isInstallable, isInstalled, isElectronDesktop, install } = usePWAInstall();

  // If already running as an installed Windows Electron app, still hide extra install prompt badge in header
  if (isElectronDesktop && variant === 'header') {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable && !isInstalled) {
      const ok = await install();
      if (ok) return;
    }
    onOpenWindowsSetup();
  };

  if (variant === 'portal') {
    return (
      <button
        type="button"
        onClick={handleClick}
        className="flex items-center gap-1.5 px-3.5 py-2 rounded-[7px] bg-white/10 hover:bg-white/20 border border-white/20 text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
        title="Install Windows Desktop App or Download Setup.exe Kit"
      >
        <MonitorDown className="w-3.5 h-3.5 text-[#7ca8dc]" />
        <span>{isInstallable && !isInstalled ? 'Install App' : 'Windows Setup'}</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[#e2edff] hover:text-white rounded-lg hover:bg-white/10 transition-colors cursor-pointer whitespace-nowrap"
      title="Install Windows Desktop App or Download Setup.exe Kit"
    >
      <MonitorDown className="w-3.5 h-3.5 text-[#7ca8dc]" />
      <span className="hidden lg:inline">
        {isInstallable && !isInstalled ? 'Install App' : 'Windows Setup'}
      </span>
    </button>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-medium text-white shadow-lg">
      <span className="h-2 w-2 rounded-full bg-white animate-pulse" />
      Offline Mode — Local PDF tools remain active.
    </div>
  );
};
