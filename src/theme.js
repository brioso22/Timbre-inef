// Tokens de diseño centralizados: colores (alto contraste, WCAG AA), espaciados, radios y tipografía.
// Regla: el texto blanco SOLO se usa sobre fondos oscuros (relación de contraste ≥ 4.5:1).

export const colors = {
  // Superficies
  bg: '#E9EEF5',          // fondo de la app
  surface: '#FFFFFF',     // tarjetas
  surfaceAlt: '#F1F4F9',  // celdas de datos dentro de tarjetas
  border: '#8A94A6',      // bordes de controles (3:1 sobre blanco)
  divider: '#D5DBE5',

  // Texto
  text: '#0F172A',        // 17.8:1 sobre blanco
  textMuted: '#334155',   // 10.4:1 sobre blanco
  placeholder: '#5B6474', // 6.0:1 sobre blanco
  onDark: '#FFFFFF',      // solo sobre los colores "fuertes" de abajo

  // Colores fuertes (fondos de botón / encabezado; todos ≥ 5:1 con texto blanco)
  primary: '#0B3D91',     // 10.0:1
  primaryDark: '#082B66',
  success: '#1B5E20',     // 7.9:1
  danger: '#B71C1C',      // 6.6:1
  neutral: '#3F4A5A',     // 9.0:1
  accent: '#8C3A00',      // 7.7:1 (naranja oscuro)
  teal: '#00574B',        // 8.5:1

  // Fondos suaves con texto oscuro del mismo tono (≥ 7.5:1)
  primarySoft: '#DCE6F7', primaryOnSoft: '#0B3D91',
  successSoft: '#DCEFDD', successOnSoft: '#14491A',
  dangerSoft: '#FBE0E0',  dangerOnSoft: '#8E1414',
  warningSoft: '#FFF1C7', warningOnSoft: '#5A3B00',
  neutralSoft: '#E4E8EE', neutralOnSoft: '#1F2937',

  // Encabezado
  headerText: '#FFFFFF',
  headerSub: '#D6E2F7',   // 7.7:1 sobre primary
};

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 };
export const radius = { sm: 8, md: 12, lg: 16, pill: 999 };

export const font = {
  caption: 13,
  body: 15,
  label: 15,
  button: 16,
  title: 18,
  header: 22,
  display: 30,
};
export const weight = { regular: '400', medium: '600', bold: '700' };

// Ancho máximo del contenido en tabletas / pantallas grandes.
export const MAX_CONTENT_WIDTH = 760;
// Límite de escalado por accesibilidad (texto grande del sistema) para que nada se desborde.
export const MAX_FONT_SCALE = 1.4;
