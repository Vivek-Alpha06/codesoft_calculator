/**
 * storage.js
 * Thin, safe wrapper around localStorage with namespacing and JSON handling.
 * Everything the app persists (theme, memory, history, settings) goes through here
 * so failures (private mode, quota) degrade gracefully instead of throwing.
 */
(function (global) {
  'use strict';

  const PREFIX = 'calc3d:';

  /** Read a JSON value from localStorage, returning `fallback` on any failure. */
  function get(key, fallback) {
    try {
      const raw = localStorage.getItem(PREFIX + key);
      if (raw === null || raw === undefined) return fallback;
      return JSON.parse(raw);
    } catch (err) {
      return fallback;
    }
  }

  /** Persist a JSON-serialisable value. Silently ignores quota / access errors. */
  function set(key, value) {
    try {
      localStorage.setItem(PREFIX + key, JSON.stringify(value));
      return true;
    } catch (err) {
      return false;
    }
  }

  /** Remove a single key. */
  function remove(key) {
    try {
      localStorage.removeItem(PREFIX + key);
    } catch (err) {
      /* ignore */
    }
  }

  global.Storage3D = { get, set, remove };
})(window);
