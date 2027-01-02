import React from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import Layout from './src/components/Layout.jsx';
import ModalitiesPage from './src/pages/ModalitiesPage.jsx';
import './src/style.css';

const rows = Array.from({ length: 10 }, (_, index) => ({
  id: index + 1,
  ae_title: `CT_ROOM_${String(index + 1).padStart(2, '0')}`,
  device_name: index === 0 ? 'Wide Bore Multislice Computed Tomography Scanner' : `CT scanner ${index + 1}`,
  description: 'High resolution diagnostic imaging modality with a long but readable detail description.',
  pacs_ip: `192.168.10.${100 + index}`,
  submitted_ip: index % 3 ? `192.168.10.${100 + index}` : null,
  location: 'Radiology Department · Ground Floor · Imaging Room 2',
  port: 104,
  validation_status: index % 3 ? 'MATCH' : 'PENDING',
  ae_title_duplicate: index === 1 ? 'DUPLICATE' : 'UNIQUE',
  pacs_ip_duplicate: 'UNIQUE',
  submitted_ip_duplicate: index === 1 ? 'DUPLICATE' : 'UNIQUE',
  cross_reference_ip_conflict: 'UNIQUE',
}));

createRoot(document.getElementById('root')).render(
  <MemoryRouter initialEntries={['/modalities']}>
    <Layout user={{ username: 'admin', role: 'ADMIN' }} onLogout={() => {}} onRefresh={() => {}} refreshing={false} toasts={[]} onDismissToast={() => {}}>
      <ModalitiesPage rows={rows} loading={false} error="" onRefresh={() => {}} onLoadHistory={async () => ({ history: [] })} />
    </Layout>
  </MemoryRouter>,
);

window.setTimeout(() => {
  const main = document.querySelector('.main');
  const panel = document.querySelector('.inventory-panel');
  const tableWrap = document.querySelector('.inventory-table-scroll');
  const table = document.querySelector('.inventory-table');
  const firstRow = document.querySelector('.inventory-table tbody tr');
  document.body.dataset.layoutMetrics = JSON.stringify({
    viewport: [innerWidth, innerHeight],
    document: [document.documentElement.clientWidth, document.documentElement.scrollWidth, document.documentElement.clientHeight, document.documentElement.scrollHeight],
    main: main && [Math.round(main.getBoundingClientRect().left), Math.round(main.clientWidth), Math.round(main.scrollWidth)],
    panel: panel && [Math.round(panel.getBoundingClientRect().width), panel.clientWidth, panel.scrollWidth],
    tableWrap: tableWrap && [Math.round(tableWrap.getBoundingClientRect().width), tableWrap.clientWidth, tableWrap.scrollWidth],
    table: table && [Math.round(table.getBoundingClientRect().width), table.clientWidth, table.scrollWidth],
    rowHeight: firstRow && Math.round(firstRow.getBoundingClientRect().height),
    responsiveCards: Boolean(table?.matches('.responsive-cards')) && innerWidth <= 1100,
  });
}, 800);
