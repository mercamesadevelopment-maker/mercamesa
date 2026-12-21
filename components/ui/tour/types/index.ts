/** Un paso del recorrido: señala `[data-tour="<objetivo>"]` o, sin objetivo, sale centrado. */
export interface TourStep {
  objetivo?: string;
  titulo: string;
  texto: string;
}

/** El recuadro del elemento señalado, en coordenadas de la ventana. */
export interface TourRect {
  top: number;
  left: number;
  width: number;
  height: number;
}
