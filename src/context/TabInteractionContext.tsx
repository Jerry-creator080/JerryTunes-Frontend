import React, { createContext, useContext, useRef, useCallback, useMemo } from 'react';

interface TabInteractionContextType {
  registerSearchRetapHandler: (fn: () => void) => () => void;
  triggerSearchRetap: () => void;
  registerLibraryRootRetapHandler: (fn: () => void) => () => void;
  triggerLibraryRootRetap: () => void;
}

const TabInteractionContext = createContext<TabInteractionContextType | undefined>(undefined);

export const TabInteractionProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const searchRetapRef = useRef<(() => void) | null>(null);
  const libraryRetapRef = useRef<(() => void) | null>(null);

  const registerSearchRetapHandler = useCallback((fn: () => void) => {
    searchRetapRef.current = fn;
    return () => {
      if (searchRetapRef.current === fn) {
        searchRetapRef.current = null;
      }
    };
  }, []);

  const triggerSearchRetap = useCallback(() => {
    searchRetapRef.current?.();
  }, []);

  const registerLibraryRootRetapHandler = useCallback((fn: () => void) => {
    libraryRetapRef.current = fn;
    return () => {
      if (libraryRetapRef.current === fn) {
        libraryRetapRef.current = null;
      }
    };
  }, []);

  const triggerLibraryRootRetap = useCallback(() => {
    libraryRetapRef.current?.();
  }, []);

  const value = useMemo(
    () => ({
      registerSearchRetapHandler,
      triggerSearchRetap,
      registerLibraryRootRetapHandler,
      triggerLibraryRootRetap,
    }),
    [
      registerSearchRetapHandler,
      triggerSearchRetap,
      registerLibraryRootRetapHandler,
      triggerLibraryRootRetap,
    ]
  );

  return (
    <TabInteractionContext.Provider value={value}>
      {children}
    </TabInteractionContext.Provider>
  );
};

export const useTabInteraction = () => {
  const ctx = useContext(TabInteractionContext);
  if (!ctx) {
    throw new Error('useTabInteraction must be used within a TabInteractionProvider');
  }
  return ctx;
};

