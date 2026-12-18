import React from 'react';
import { Slot } from 'expo-router';
import { IPadShell } from '@/components/IPadShell';

export default function TabsLayout() {
  return (
    <IPadShell>
      <Slot />
    </IPadShell>
  );
}
