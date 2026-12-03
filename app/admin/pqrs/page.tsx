'use client';

import React from 'react';
import { PqrsView } from '@/features/pqrs/components/PqrsView';

export default function AdminPqrsPage() {
  return (
    <PqrsView
      scope="admin"
      title="PQRSF"
      subtitle="Todos los casos de compradores y comercios. Los que están «en revisión» esperan tu decisión."
    />
  );
}
