/* Puts the React board into the view's root, on Chakra UI v3. The system
   (src/ui/theme.js) has no reset and no cascade layers and keeps its tokens on
   the board's own box; emotion's rules are scoped under .fortnight
   (src/ui/scope.js). Light or dark comes from the controller (Obsidian's
   theme class) as a `light`/`dark` class on .fn-app and as the tones the
   components read. One style cache per document (a pop-out window has its
   own <head>) serves every open board there, and is removed when the last
   one closes. */
import React, { useSyncExternalStore } from 'react';
import { createRoot } from 'react-dom/client';
import { CacheProvider } from '@emotion/react';
import { ChakraProvider } from '@chakra-ui/react';
import { system } from './theme';
import { makeCache, dropCache } from './scope';
import { App } from './App';

const caches = new Map();

function Root({ ctl, cache }) {
  useSyncExternalStore(ctl.subscribe.bind(ctl), ctl.snapshot.bind(ctl));
  return (
    <CacheProvider value={cache}>
      <ChakraProvider value={system}>
        <App ctl={ctl} />
      </ChakraProvider>
    </CacheProvider>
  );
}

export function mountApp(el, ctl) {
  const doc = el.ownerDocument;
  let entry = caches.get(doc);
  if (!entry) { entry = { cache: makeCache(doc.head), users: 0 }; caches.set(doc, entry); }
  entry.users++;
  const root = createRoot(el);
  root.render(<Root ctl={ctl} cache={entry.cache} />);
  return () => {
    root.unmount();
    entry.users--;
    if (entry.users <= 0) { dropCache(entry.cache); caches.delete(doc); }
  };
}
