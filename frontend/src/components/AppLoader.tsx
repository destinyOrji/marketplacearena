/**
 * AppLoader — full-screen branded loading screen
 * Used as the Suspense fallback for all lazy-loaded routes.
 * Features the logo, animated pulse ring, progress bar, and tagline.
 */
import React, { useEffect, useState } from 'react';
import logo from '../logo.png';

const AppLoader: React.FC = () => {
  const [progress, setProgress] = useState(0);

  // Simulate a progress bar filling up
  useEffect(() => {
    const steps = [15, 35, 55, 72, 85, 93, 97];
    let i = 0;
    const tick = () => {
      if (i < steps.length) {
        setProgress(steps[i]);
        i++;
        setTimeout(tick, 300 + Math.random() * 200);
      }
    };
    setTimeout(tick, 100);
  }, []);

  return (
    <div className="fixed inset-0 z-[9999] flex flex-col items-center justify-center bg-white">

      {/* Subtle grid background */}
      <div
        className="absolute inset-0 opacity-[0.03]"
        style={{
          backgroundImage:
            'linear-gradient(#1d4ed8 1px, transparent 1px), linear-gradient(to right, #1d4ed8 1px, transparent 1px)',
          backgroundSize: '40px 40px',
        }}
      />

      {/* Main content */}
      <div className="relative flex flex-col items-center gap-8 px-8">

        {/* Logo with animated ring */}
        <div className="relative flex items-center justify-center">
          {/* Outer pulse ring */}
          <div className="absolute w-36 h-36 rounded-full border-2 border-blue-200 animate-ping opacity-30" />
          {/* Inner ring */}
          <div className="absolute w-28 h-28 rounded-full border border-blue-100 animate-pulse" />
          {/* Logo container */}
          <div className="relative w-24 h-24 rounded-2xl bg-white shadow-xl shadow-blue-100/50 flex items-center justify-center border border-gray-100">
            <img
              src={logo}
              alt="Health Market Arena"
              className="w-16 h-16 object-contain"
            />
          </div>
        </div>

        {/* App name + tagline */}
        <div className="text-center space-y-1.5">
          <h1 className="text-2xl font-bold text-gray-900 tracking-tight">
            Health Market Arena
          </h1>
          <p className="text-sm text-gray-400 font-medium">
            Your health, our marketplace
          </p>
        </div>

        {/* Progress bar */}
        <div className="w-56 space-y-2">
          <div className="h-1 w-full bg-gray-100 rounded-full overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-blue-500 to-blue-600 rounded-full transition-all duration-500 ease-out"
              style={{ width: `${progress}%` }}
            />
          </div>
          <p className="text-center text-xs text-gray-300 font-medium tracking-wide">
            Loading…
          </p>
        </div>

      </div>

      {/* Bottom credit */}
      <p className="absolute bottom-6 text-xs text-gray-300">
        © {new Date().getFullYear()} Health Market Arena
      </p>
    </div>
  );
};

export default AppLoader;
