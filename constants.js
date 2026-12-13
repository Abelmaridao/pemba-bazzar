// Constantes e utilitários partilhados (sem dependências)
export const PAYMENT_NOTICE = 'Os pagamentos são realizados diretamente entre compradores e vendedores. O Pemba Bazaar não recebe nem processa pagamentos.';

export const DEFAULT_CATEGORIES = [
  { id: 'telemoveis', name: 'Telemóveis', icon: '📱' },
  { id: 'computadores', name: 'Computadores', icon: '💻' },
  { id: 'vestuario', name: 'Vestuário', icon: '👕' },
  { id: 'calcados', name: 'Calçados', icon: '👟' },
  { id: 'automoveis', name: 'Automóveis', icon: '🚗' },
  { id: 'motorizadas', name: 'Motorizadas', icon: '🏍️' },
  { id: 'imoveis', name: 'Imóveis', icon: '🏠' },
  { id: 'eletrodomesticos', name: 'Eletrodomésticos', icon: '🔌' },
  { id: 'moveis', name: 'Móveis', icon: '🛋️' },
  { id: 'beleza', name: 'Beleza e cosméticos', icon: '💄' },
  { id: 'desporto', name: 'Desporto', icon: '⚽' },
  { id: 'alimentacao', name: 'Alimentação', icon: '🍲' },
  { id: 'outros', name: 'Outros produtos', icon: '📦' }
];

export const PROVINCES = ['Bengo', 'Benguela', 'Bié', 'Cabinda', 'Cuando Cubango', 'Cuanza Norte', 'Cuanza Sul', 'Cunene', 'Huambo', 'Huíla', 'Luanda', 'Lunda Norte', 'Lunda Sul', 'Malanje', 'Moxico', 'Namibe', 'Uíge', 'Zaire'];

export const REPORT_REASONS = [
  'Suspeita de fraude ou burla',
  'Produto proibido ou ilegal',
  'Conteúdo impróprio ou ofensivo',
  'Preço enganoso',
  'Anúncio duplicado ou spam',
  'Comportamento abusivo',
  'Outro motivo'
];

// Remove caracteres de controlo e etiquetas perigosas; limita o tamanho.
export const clean = (s, max = 500) => String(s ?? '')
  .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
  .replace(/<\s*\/?\s*(script|iframe|object|embed|style|link|meta)[^>]*>/gi, '')
  .trim()
  .slice(0, max);

export const norm = s => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
export const isEmail = e => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(e || '').trim());
export const digits = s => String(s ?? '').replace(/\D/g, '');
export const isPhone = p => { const d = digits(p); return d.length >= 7 && d.length <= 15 && /^[+\d][\d\s\-()]*$/.test(String(p).trim()); };
export const slug = s => norm(s).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 30) || 'cat';
export const safeUrl = u => /^(https:\/\/|data:image\/|http:\/\/localhost[:/])/i.test(String(u || '')) ? String(u) : '';
