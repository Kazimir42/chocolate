'use client';

import { useState, useCallback, useEffect } from 'react';
import { STORAGE_KEYS } from '../lib/constants';
import { getStorageItem, getStorageNumber, setStorageItem, setStorageValue } from '../lib/storage';

/**
 * Hook to manage workout profiles (CRUD)
 */
export function useProfiles() {
  const [profiles, setProfiles] = useState([]);
  const [activeProfileId, setActiveProfileId] = useState(null);

  // Load from localStorage on mount
  useEffect(() => {
    const savedProfiles = getStorageItem(STORAGE_KEYS.PROFILES, []);
    const savedActiveId = getStorageItem(STORAGE_KEYS.ACTIVE_PROFILE_ID, null);
    setProfiles(savedProfiles);
    setActiveProfileId(savedActiveId);
  }, []);

  // Save a new profile from the current workout.
  // Steps/cycles can be passed directly (localStorage writes are debounced,
  // so reading them back could miss the very latest edits).
  const saveProfile = useCallback((name, currentSteps = null, currentCycles = null) => {
    const steps = currentSteps ?? getStorageItem(STORAGE_KEYS.STEPS, []);
    const cyclesNumber = currentCycles ?? getStorageNumber(STORAGE_KEYS.CYCLES_NUMBER, 1);
    const now = Date.now();

    const newProfile = {
      id: `profile_${now}`,
      name,
      steps,
      cyclesNumber,
      createdAt: now,
      updatedAt: now,
    };

    const updated = [...profiles, newProfile];
    setProfiles(updated);
    setStorageItem(STORAGE_KEYS.PROFILES, updated);
    setActiveProfileId(newProfile.id);
    setStorageItem(STORAGE_KEYS.ACTIVE_PROFILE_ID, newProfile.id);

    return newProfile;
  }, [profiles]);

  // Load a profile into the current workout
  const loadProfile = useCallback((id) => {
    const profile = profiles.find((p) => p.id === id);
    if (!profile) return null;

    setStorageItem(STORAGE_KEYS.STEPS, profile.steps);
    setStorageValue(STORAGE_KEYS.CYCLES_NUMBER, profile.cyclesNumber);
    setActiveProfileId(id);
    setStorageItem(STORAGE_KEYS.ACTIVE_PROFILE_ID, id);

    return profile;
  }, [profiles]);

  // Delete a profile
  const deleteProfile = useCallback((id) => {
    const updated = profiles.filter((p) => p.id !== id);
    setProfiles(updated);
    setStorageItem(STORAGE_KEYS.PROFILES, updated);
    // Remembered so a sync never brings a deleted program back
    const deleted = getStorageItem(STORAGE_KEYS.DELETED_PROFILES, []);
    if (!deleted.includes(id)) setStorageItem(STORAGE_KEYS.DELETED_PROFILES, [...deleted, id]);

    if (activeProfileId === id) {
      setActiveProfileId(null);
      setStorageItem(STORAGE_KEYS.ACTIVE_PROFILE_ID, null);
    }
  }, [profiles, activeProfileId]);

  // Update a profile
  const updateProfile = useCallback((id, newName) => {
    const updated = profiles.map((p) =>
      p.id === id ? { ...p, name: newName, updatedAt: Date.now() } : p
    );
    setProfiles(updated);
    setStorageItem(STORAGE_KEYS.PROFILES, updated);
  }, [profiles]);

  // Replace a profile's steps (after "Mettre à jour la séance").
  // Reads the stored list so it never overwrites a fresher one.
  const replaceProfileSteps = useCallback((id, steps) => {
    const stored = getStorageItem(STORAGE_KEYS.PROFILES, []);
    const updated = stored.map((p) => (p.id === id ? { ...p, steps, updatedAt: Date.now() } : p));
    setProfiles(updated);
    setStorageItem(STORAGE_KEYS.PROFILES, updated);
  }, []);

  // Deselect the active profile
  const deselectProfile = useCallback(() => {
    setActiveProfileId(null);
    setStorageItem(STORAGE_KEYS.ACTIVE_PROFILE_ID, null);
  }, []);

  // Sync the active profile with current workout data
  const syncActiveProfile = useCallback((steps, cyclesNumber) => {
    if (!activeProfileId) return;
    // Only a real change counts as an edit: the date decides which device
    // wins at the next sync, and merely opening a program must not bump it
    const current = profiles.find((p) => p.id === activeProfileId);
    if (!current) return;
    if (JSON.stringify([current.steps, current.cyclesNumber]) === JSON.stringify([steps, cyclesNumber])) return;
    const updated = profiles.map((p) =>
      p.id === activeProfileId ? { ...p, steps, cyclesNumber, updatedAt: Date.now() } : p
    );
    setProfiles(updated);
    setStorageItem(STORAGE_KEYS.PROFILES, updated);
  }, [profiles, activeProfileId]);

  return {
    profiles,
    activeProfileId,
    saveProfile,
    loadProfile,
    deleteProfile,
    updateProfile,
    deselectProfile,
    syncActiveProfile,
    replaceProfileSteps,
  };
}
