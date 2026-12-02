import { useState, useEffect } from 'react';

export default function useBreakpoint() {
  const [breakpoint, setBreakpoint] = useState({
    isMobile: window.innerWidth < 768,
    isTablet: window.innerWidth >= 768 && window.innerWidth < 1024,
    isDesktop: window.innerWidth >= 1024,
    width: window.innerWidth
  });

  useEffect(() => {
    const manejarResize = () => {
      const width = window.innerWidth;
      setBreakpoint({
        isMobile: width < 768,
        isTablet: width >= 768 && width < 1024,
        isDesktop: width >= 1024,
        width: width
      });
    };

    // Escuchamos el cambio de tamaño de pantalla
    window.addEventListener('resize', manejarResize);
    
    // Limpiamos el evento al desmontar el componente
    return () => window.removeEventListener('resize', manejarResize);
  }, []);

  return breakpoint;
}