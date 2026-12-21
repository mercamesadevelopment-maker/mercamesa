'use client';

import React, { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Settings2 } from 'lucide-react';
import { fetchPlatformStatus } from '@/features/platform/services/platform.service';
import { CategoriesTab } from './components/categories-tab';
import { MeasurementUnitsTab } from './components/measurement-units-tab';
import { ModulesTab } from './components/modules-tab';
import { DocumentTypesTab } from './components/document-types-tab';
import { StoreCategoriesTab } from './components/store-categories-tab';
import { OrderRulesTab } from './components/order-rules-tab';
import { StoreGroupsTab } from './components/store-groups-tab';
import { IdentificationTab } from './components/identification-tab';
import { PricingTab } from './components/pricing-tab';
import { LegalDocumentsTab } from './components/legal-documents-tab';
import { PqrsSettingsTab } from './components/pqrs-settings-tab';
import { PlatformPauseTab } from './components/platform-pause-tab';
import { AddressChangeSettingsTab } from './components/address-change-settings-tab';
import { SettingsNav } from './components/settings-nav';
import { tabFromUrl, visibleGroups, type TabKey } from './config/tabs';

const CONTENIDO: Record<TabKey, React.ComponentType> = {
  categories: CategoriesTab,
  units: MeasurementUnitsTab,
  store_categories: StoreCategoriesTab,
  store_groups: StoreGroupsTab,
  documents: DocumentTypesTab,
  identification: IdentificationTab,
  order_rules: OrderRulesTab,
  pricing: PricingTab,
  address_change: AddressChangeSettingsTab,
  pqrs: PqrsSettingsTab,
  modules: ModulesTab,
  legal: LegalDocumentsTab,
  platform: PlatformPauseTab,
};

export default function AdminSettingsPage() {
  return (
    <Suspense fallback={null}>
      <AdminSettingsContent />
    </Suspense>
  );
}

function AdminSettingsContent() {
  const searchParams = useSearchParams();
  const tabUrl = searchParams.get('tab');
  const [activeTab, setActiveTab] = useState<TabKey>(tabFromUrl(tabUrl, false) ?? 'categories');

  // «Estado de la plataforma» es solo del superadmin. El servidor lo exige igual;
  // esto solo evita mostrarle al admin una pestaña que no le responde.
  const [esSuperadmin, setEsSuperadmin] = useState(false);
  useEffect(() => {
    fetchPlatformStatus()
      .then((s) => {
        setEsSuperadmin(s.canManage);
        const pedida = tabFromUrl(tabUrl, s.canManage);
        if (pedida) setActiveTab(pedida);
      })
      .catch(() => setEsSuperadmin(false));
  }, [tabUrl]);

  const groups = visibleGroups(esSuperadmin);
  const tabs = groups.flatMap((g) => g.tabs);
  const actual = tabs.find((t) => t.key === activeTab) ?? tabs[0];
  const Contenido = CONTENIDO[actual.key];

  return (
    <div className="mx-auto max-w-7xl animate-fade-up space-y-8 p-6 lg:p-10">
      <div className="flex items-center gap-3 border-b border-mm-crd/40 pb-6">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-mm-g text-white shadow-md">
          <Settings2 className="h-6 w-6" />
        </div>
        <div>
          <h1 className="font-display text-3xl text-mm-g">Parametrización del sistema</h1>
          <p className="mt-0.5 text-sm text-mm-txs">Catálogos globales y reglas de MercaMesa.</p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-10">
        <aside className="lg:sticky lg:top-6 lg:self-start">
          <SettingsNav groups={groups} active={actual.key} onChange={setActiveTab} />
        </aside>

        <section className="min-w-0 space-y-5">
          <header>
            <h2 className="font-display text-2xl text-mm-g">{actual.label}</h2>
            <p className="mt-1 max-w-3xl text-sm leading-relaxed text-mm-txs">{actual.description}</p>
          </header>
          <div className="rounded-[32px] border border-mm-crd bg-white p-6 shadow-sm lg:p-8">
            {actual.key === 'platform' && !esSuperadmin ? null : <Contenido />}
          </div>
        </section>
      </div>
    </div>
  );
}
