export interface TableColumn<T> {
  key: string;
  label: string;
  sortable?: boolean;
  render?: (item: T) => React.ReactNode;
}

export interface TableProps<T> {
  data: T[];
  columns: TableColumn<T>[];
  sortKey?: string | null;
  sortOrder?: 'asc' | 'desc';
  onSort?: (key: string) => void;
  page?: number;
  totalPages?: number;
  onPageChange?: (page: number) => void;
  rowsPerPage?: number;
  onRowsPerPageChange?: (rows: number) => void;
  rowsPerPageOptions?: number[];
  emptyMessage?: string;
  actions?: (item: T) => React.ReactNode;
  expandableContent?: (item: T) => React.ReactNode;
  /** Clic en la fila, para abrir su detalle. Si hay `expandableContent`, manda el despliegue. */
  onRowClick?: (item: T) => void;

  // Selection props
  selectedKeys?: Set<string | number>;
  onSelectionChange?: (keys: Set<string | number>) => void;
  getRowKey?: (item: T) => string | number;
}
