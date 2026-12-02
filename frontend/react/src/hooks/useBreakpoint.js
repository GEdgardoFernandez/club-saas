import { useState, useEffect } from 'react';

const obtenerEstadoViewport = () => {
  const width = typeof window !== 'undefined' ? window.innerWidth : 1280;
  return {
    isMobile: width < 768,
    isTablet: width >= 768 && width < 1024,
    isDesktop: width >= 1024,
    width,
  };
};

export default function useBreakpoint() {
  const [breakpoint, setBreakpoint] = useState(obtenerEstadoViewport);

  useEffect(() => {
    const manejarResize = () => {
      setBreakpoint(obtenerEstadoViewport());
    };

    window.addEventListener('resize', manejarResize);
    return () => window.removeEventListener('resize', manejarResize);
  }, []);

  return breakpoint;
}