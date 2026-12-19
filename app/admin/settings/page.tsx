'use client';

import React, { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { FolderTree, Scale, LayoutGrid, FileCheck, Settings2, Store, Wallet, Users, IdCard, Percent, Gavel, LifeBuoy, Power, MapPinned } from 'lucide-react';
import { fetchPlatformStatus } from '@/features/platform/services/platform.service';
import { CategoriesTab } from './components/categories-tab';
import { MeasurementUnitsTab } from './components/measurement-units-tab';
import { ModulesTab } from './components/modules-tab';
import { DocumentTypesTab } from './components/document-types-tab';
import { StoreCategoriesTab } from './components/store-categories-tab';
import { OrderMinPriceTab } from './components/order-min-price-tab';
import { StoreGroupsTab } from './components/store-groups-tab';
import { IdentificationTab } from './components/identification-tab';
import { PricingTab } from './components/pricing-tab';
import { LegalDocumentsTab } from './components/legal-documents-tab';
import { PqrsSettingsTab } from './components/pqrs-settings-tab';
import { PlatformPauseTab } from './components/platform-pause-tab';
import { AddressChangeSettingsTab } from './components/address-change-settings-tab';

type TabKey =
  | 'categories'
  | 'units'
  | 'modules'
  | 'documents'
  | 'store_categories'
  | 'store_groups'
  | 'identification'
  | 'pricing'
  | 'order_min_price'
  | 'legal'
  | 'pqrs'
  | 'address_change'
  | 'platform';

const TABS: { key: TabKey; label: string; icon: React.ElementType; description: string; soloSuperadmin?: boolean }[] = [
  {
    key: 'categories',
    label: 'Categorías del producto',
    icon: FolderTree,
    description: 'Catálogo de categorías y subcategorías de productos',
  },
  {
    key: 'units',
    label: 'Unidades de Medida',
    icon: Scale,
    description: 'Unidades estándar para comercialización de productos',
  },
  {
    key: 'modules',
    label: 'Módulos del Sistema',
    icon: LayoutGrid,
    description: 'Rutas y módulos disponibles en la plataforma',
  },
  {
    key: 'documents',
    label: 'Tipos de Documento',
    icon: FileCheck,
    description: 'Requisitos documentales para verificación de comercios',
  },
  {
    key: 'store_categories',
    label: 'Categorías de Comercio',
    icon: Store,
    description: 'Clasificación del tipo de negocio de cada comercio (Frutería, Carnicería, etc.)',
  },
  {
    key: 'store_groups',
    label: 'Grupos de Comercios',
    icon: Users,
    description:
      'Comercios de un mismo dueño que comparten los productos del catálogo marcados como exclusivos de su grupo',
  },
  {
    key: 'identification',
    label: 'Tipos de Persona e Identificación',
    icon: IdCard,
    description:
      'Tipos de persona y qué identificación admite cada uno (Natural → CC, Jurídica → NIT, Establecimiento de comercio → NIT o RUT)',
  },
  {
    key: 'pricing',
    label: 'Tarifas y Comisiones',
    icon: Percent,
    description:
      'Gastos administrativos y operativos que se le cobran al comprador, y con qué productos de Siigo se facturan (Productos de terceros y Domicilio). El domicilio se cotiza en vivo con el operador logístico.',
  },
  {
    key: 'order_min_price',
    label: 'Precio Mínimo de Orden',
    icon: Wallet,
    description: 'Valor mínimo en productos requerido para completar un pedido.',
  },
  {
    key: 'legal',
    label: 'Términos y Política de Datos',
    icon: Gavel,
    description:
      'Los PDF de los términos y condiciones y de la política de tratamiento de datos. Al publicar una versión nueva se le avisa a todos los usuarios activos y se les vuelve a pedir que la acepten.',
  },
  {
    key: 'pqrs',
    label: 'PQRSF',
    icon: LifeBuoy,
    description:
      'Cuánto tiempo tiene el comprador para reclamar por un producto y cuánto el comercio para responder antes de que el caso pase a MercaMesa.',
  },
  {
    key: 'address_change',
    label: 'Cambio de dirección',
    icon: MapPinned,
    description:
      'Cuántos minutos tiene el comprador, después de pagar, para cambiar la dirección de entrega. Se cierra antes si ya hay un domiciliario asignado.',
  },
  {
    key: 'platform',
    label: 'Estado de la plataforma',
    icon: Power,
    description:
      'Apagar la plataforma ante mejoras, fraude, un ataque o vacaciones. Mientras está en pausa solo entra el superadmin; los demás ven una pantalla con el mensaje que se deje aquí.',
    soloSuperadmin: true,
  },
];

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
  const [activeTab, setActiveTab] = useState<TabKey>(
    TABS.some((t) => t.key === tabUrl && !t.soloSuperadmin) ? (tabUrl as TabKey) : 'categories'
  );

  // «Estado de la plataforma» es solo del superadmin. El servidor lo exige igual;
  // esto solo evita mostrarle al admin una pestaña que no le responde.
  const [esSuperadmin, setEsSuperadmin] = useState(false);
  useEffect(() => {
    fetchPlatformStatus()
      .then((s) => {
        setEsSuperadmin(s.canManage);
        if (s.canManage && tabUrl === 'platform') setActiveTab('platform');
      })
      .catch(() => setEsSuperadmin(false));
  }, [tabUrl]);

  const tabs = TABS.filter((t) => !t.soloSuperadmin || esSuperadmin);
  const currentTabObj = tabs.find((t) => t.key === activeTab) || tabs[0];

  return (
    <div className="p-6 lg:p-10 max-w-7xl mx-auto space-y-8 animate-fade-up">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-mm-crd/40 pb-6">
        <div>
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 bg-mm-g text-white rounded-2xl flex items-center justify-center shadow-md">
              <Settings2 className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-3xl font-display text-mm-g">Parametrización del Sistema</h1>
              <p className="text-sm text-mm-txs mt-0.5">
                Administra los catálogos globales y configuraciones maestras de Mercamesa.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Tabs Navigation */}
      <div className="flex flex-wrap gap-2 border-b border-mm-crd/50 pb-2">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              onClick={() => setActiveTab(tab.key)}
              className={`flex items-center gap-2.5 px-5 py-3 rounded-2xl text-sm font-bold transition-all duration-200 cursor-pointer ${
                isActive
                  ? 'bg-mm-g text-white shadow-md shadow-mm-g/20 scale-[1.02]'
                  : 'bg-white text-mm-txs hover:text-mm-g hover:bg-mm-gbg/60 border border-mm-crd/30'
              }`}
            >
              <Icon className={`w-4 h-4 ${isActive ? 'text-white' : 'text-mm-txw'}`} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Tab Context Card */}
      <div className="bg-mm-gbg/20 p-4 rounded-2xl border border-mm-crd/30 flex items-center justify-between">
        <p className="text-xs text-mm-txs font-medium">
          {currentTabObj.description}
        </p>
      </div>

      {/* Tab Contents */}
      <div className="bg-white p-6 lg:p-8 rounded-[32px] border border-mm-crd shadow-sm">
        {activeTab === 'categories' && <CategoriesTab />}
        {activeTab === 'units' && <MeasurementUnitsTab />}
        {activeTab === 'modules' && <ModulesTab />}
        {activeTab === 'documents' && <DocumentTypesTab />}
        {activeTab === 'store_categories' && <StoreCategoriesTab />}
        {activeTab === 'store_groups' && <StoreGroupsTab />}
        {activeTab === 'identification' && <IdentificationTab />}
        {activeTab === 'pricing' && <PricingTab />}
        {activeTab === 'order_min_price' && <OrderMinPriceTab />}
        {activeTab === 'legal' && <LegalDocumentsTab />}
        {activeTab === 'pqrs' && <PqrsSettingsTab />}
        {activeTab === 'address_change' && <AddressChangeSettingsTab />}
        {activeTab === 'platform' && esSuperadmin && <PlatformPauseTab />}
      </div>
    </div>
  );
}
