import { AppLanguage } from '../types/editor';

export const LANGUAGE_OPTIONS: Array<{
  id: AppLanguage;
  label: string;
  nativeLabel: string;
  dir: 'ltr' | 'rtl';
}> = [
  { id: 'en', label: 'English', nativeLabel: 'English', dir: 'ltr' },
  { id: 'bn', label: 'Bengali', nativeLabel: 'বাংলা', dir: 'ltr' },
  { id: 'es', label: 'Spanish', nativeLabel: 'Español', dir: 'ltr' },
  { id: 'ar', label: 'Arabic', nativeLabel: 'العربية', dir: 'rtl' },
];

export type TranslationKey =
  | 'app.title'
  | 'menu.file'
  | 'menu.edit'
  | 'menu.image'
  | 'menu.layer'
  | 'menu.select'
  | 'menu.filter'
  | 'menu.presets'
  | 'menu.aiStudio'
  | 'menu.view'
  | 'menu.window'
  | 'menu.help'
  | 'action.import'
  | 'action.save'
  | 'action.export'
  | 'action.undo'
  | 'action.redo'
  | 'action.rulers'
  | 'action.gamutWarning'
  | 'action.freqSeparation'
  | 'action.multiMerge'
  | 'action.rawDevelop'
  | 'action.workspaceSync'
  | 'action.liquify'
  | 'action.selectMask'
  | 'settings.title'
  | 'settings.language'
  | 'settings.gpuEngine'
  | 'settings.stylusCurve'
  | 'mobile.home'
  | 'mobile.presets'
  | 'mobile.aiStudio'
  | 'mobile.templates'
  | 'mobile.projects'
  | 'mobile.gallery'
  | 'mobile.tools'
  | 'mobile.adjust'
  | 'mobile.layers'
  | 'mobile.history'
  | 'studio.vertexEditor'
  | 'studio.localVault'
  | 'studio.viewfinder'
  | 'studio.videoExtractor'
  | 'studio.mockup3d'
  | 'studio.offlineBundle'
  | 'studio.guidedLessons'
  | 'studio.smartGuides'
  | 'studio.flattenPolygon'
  | 'studio.gridSnap';

const DICTIONARIES: Record<AppLanguage, Record<TranslationKey, string>> = {
  en: {
    'app.title': 'PHOTO MASTER',
    'menu.file': 'File',
    'menu.edit': 'Edit',
    'menu.image': 'Image',
    'menu.layer': 'Layer',
    'menu.select': 'Select',
    'menu.filter': 'Filter',
    'menu.presets': 'Presets',
    'menu.aiStudio': 'AI Studio',
    'menu.view': 'View',
    'menu.window': 'Window',
    'menu.help': 'Help',
    'action.import': 'Import',
    'action.save': 'Save',
    'action.export': 'Export',
    'action.undo': 'Undo',
    'action.redo': 'Redo',
    'action.rulers': 'Rulers',
    'action.gamutWarning': 'Gamut Warning',
    'action.freqSeparation': 'Frequency Separation',
    'action.multiMerge': 'HDR / Panorama / Focus Merge...',
    'action.rawDevelop': 'Develop Camera RAW',
    'action.workspaceSync': 'Workspace Sync & Backup...',
    'action.liquify': 'Liquify',
    'action.selectMask': 'Select & Mask',
    'settings.title': 'Studio Settings',
    'settings.language': 'Interface Language',
    'settings.gpuEngine': 'WebGL2 GPU Acceleration',
    'settings.stylusCurve': 'Stylus Pressure Response Curve',
    'mobile.home': 'Home',
    'mobile.presets': 'Presets',
    'mobile.aiStudio': 'AI Studio',
    'mobile.templates': 'Templates',
    'mobile.projects': 'Projects',
    'mobile.gallery': 'Gallery',
    'mobile.tools': 'Tools',
    'mobile.adjust': 'Adjust',
    'mobile.layers': 'Layers',
    'mobile.history': 'History',
    'studio.vertexEditor': 'Vertex Edit Mode',
    'studio.localVault': 'Local Project Vault',
    'studio.viewfinder': 'Studio Viewfinder',
    'studio.videoExtractor': 'Video-to-Layers Extractor',
    'studio.mockup3d': '3D Product Mockup',
    'studio.offlineBundle': 'Offline Bundle (.pmpack)',
    'studio.guidedLessons': 'Guided Lessons',
    'studio.smartGuides': 'Smart Guides',
    'studio.flattenPolygon': 'Flatten Polygon',
    'studio.gridSnap': 'Grid Snap',
  },
  bn: {
    'app.title': 'PHOTO MASTER',
    'menu.file': 'ফাইল',
    'menu.edit': 'সম্পাদনা',
    'menu.image': 'ছবি',
    'menu.layer': 'লেয়ার',
    'menu.select': 'সিলেক্ট',
    'menu.filter': 'ফিল্টার',
    'menu.presets': 'প্রিসেট',
    'menu.aiStudio': 'AI স্টুডিও',
    'menu.view': 'ভিউ',
    'menu.window': 'উইন্ডো',
    'menu.help': 'সহায়তা',
    'action.import': 'আমদানি',
    'action.save': 'সংরক্ষণ',
    'action.export': 'এক্সপোর্ট',
    'action.undo': 'আন্ডু',
    'action.redo': 'রিডু',
    'action.rulers': 'রুলার',
    'action.gamutWarning': 'গ্যামাট সতর্কতা',
    'action.freqSeparation': 'ফ্রিকোয়েন্সি সেপারেশন',
    'action.multiMerge': 'HDR / প্যানোরামা / ফোকাস মার্জ...',
    'action.rawDevelop': 'ক্যামেরা RAW ডেভেলপ',
    'action.workspaceSync': 'ওয়ার্কস্পেস সিঙ্ক ও ব্যাকআপ...',
    'action.liquify': 'লিকুইফাই',
    'action.selectMask': 'সিলেক্ট ও মাস্ক',
    'settings.title': 'স্টুডিও সেটিংস',
    'settings.language': 'ইন্টারফেস ভাষা',
    'settings.gpuEngine': 'WebGL2 GPU এক্সিলারেশন',
    'settings.stylusCurve': 'স্টাইলাস প্রেসার কার্ভ',
    'mobile.home': 'হোম',
    'mobile.presets': 'প্রিসেট',
    'mobile.aiStudio': 'AI স্টুডিও',
    'mobile.templates': 'টেমপ্লেট',
    'mobile.projects': 'প্রজেক্ট',
    'mobile.gallery': 'গ্যালারি',
    'mobile.tools': 'টুলস',
    'mobile.adjust': 'সমন্বয়',
    'mobile.layers': 'লেয়ার',
    'mobile.history': 'ইতিহাস',
    'studio.vertexEditor': 'ভার্টেক্স এডিট মোড',
    'studio.localVault': 'লোকাল প্রজেক্ট ভল্ট',
    'studio.viewfinder': 'স্টুডিও ভিউফাইন্ডার',
    'studio.videoExtractor': 'ভিডিও থেকে লেয়ার',
    'studio.mockup3d': '৩ডি প্রোডাক্ট মকআপ',
    'studio.offlineBundle': 'অফলাইন বান্ডেল (.pmpack)',
    'studio.guidedLessons': 'গাইডেড লেসন',
    'studio.smartGuides': 'স্মার্ট গাইড',
    'studio.flattenPolygon': 'পলিগন ফ্ল্যাটেন',
    'studio.gridSnap': 'গ্রিড স্ন্যাপ',
  },
  es: {
    'app.title': 'PHOTO MASTER',
    'menu.file': 'Archivo',
    'menu.edit': 'Edición',
    'menu.image': 'Imagen',
    'menu.layer': 'Capa',
    'menu.select': 'Selección',
    'menu.filter': 'Filtro',
    'menu.presets': 'Ajustes',
    'menu.aiStudio': 'Estudio IA',
    'menu.view': 'Vista',
    'menu.window': 'Ventana',
    'menu.help': 'Ayuda',
    'action.import': 'Importar',
    'action.save': 'Guardar',
    'action.export': 'Exportar',
    'action.undo': 'Deshacer',
    'action.redo': 'Rehacer',
    'action.rulers': 'Reglas',
    'action.gamutWarning': 'Aviso de Gama',
    'action.freqSeparation': 'Separación de Frecuencias',
    'action.multiMerge': 'Fusión HDR / Panorámica / Enfoque...',
    'action.rawDevelop': 'Revelar Camera RAW',
    'action.workspaceSync': 'Sincronización y Respaldo...',
    'action.liquify': 'Licuar',
    'action.selectMask': 'Seleccionar y Aplicar Máscara',
    'settings.title': 'Ajustes del Estudio',
    'settings.language': 'Idioma de la Interfaz',
    'settings.gpuEngine': 'Aceleración GPU WebGL2',
    'settings.stylusCurve': 'Curva de Presión del Lápiz',
    'mobile.home': 'Inicio',
    'mobile.presets': 'Ajustes',
    'mobile.aiStudio': 'Estudio IA',
    'mobile.templates': 'Plantillas',
    'mobile.projects': 'Proyectos',
    'mobile.gallery': 'Galería',
    'mobile.tools': 'Herramientas',
    'mobile.adjust': 'Ajustar',
    'mobile.layers': 'Capas',
    'mobile.history': 'Historial',
    'studio.vertexEditor': 'Edición de Vértices',
    'studio.localVault': 'Bóveda Local de Proyectos',
    'studio.viewfinder': 'Visor de Estudio',
    'studio.videoExtractor': 'Extractor de Video a Capas',
    'studio.mockup3d': 'Maqueta 3D de Producto',
    'studio.offlineBundle': 'Paquete Offline (.pmpack)',
    'studio.guidedLessons': 'Lecciones Guiadas',
    'studio.smartGuides': 'Guías Inteligentes',
    'studio.flattenPolygon': 'Aplanar a Polígono',
    'studio.gridSnap': 'Ajuste a Cuadrícula',
  },
  ar: {
    'app.title': 'PHOTO MASTER',
    'menu.file': 'ملف',
    'menu.edit': 'تحرير',
    'menu.image': 'صورة',
    'menu.layer': 'طبقة',
    'menu.select': 'تحديد',
    'menu.filter': 'مرشح',
    'menu.presets': 'الإعدادات المسبقة',
    'menu.aiStudio': 'استوديو الذكاء',
    'menu.view': 'عرض',
    'menu.window': 'نافذة',
    'menu.help': 'مساعدة',
    'action.import': 'استيراد',
    'action.save': 'حفظ',
    'action.export': 'تصدير',
    'action.undo': 'تراجع',
    'action.redo': 'إعادة',
    'action.rulers': 'المساطر',
    'action.gamutWarning': 'تحذير النطاق اللوني',
    'action.freqSeparation': 'فصل الترددات',
    'action.multiMerge': 'دمج HDR / بانوراما / تركيز...',
    'action.rawDevelop': 'معالجة Camera RAW',
    'action.workspaceSync': 'مزامنة مساحة العمل...',
    'action.liquify': 'تسييل',
    'action.selectMask': 'التحديد والقناع',
    'settings.title': 'إعدادات الاستوديو',
    'settings.language': 'لغة الواجهة',
    'settings.gpuEngine': 'تسريع WebGL2 GPU',
    'settings.stylusCurve': 'منحنى ضغط القلم',
    'mobile.home': 'الرئيسية',
    'mobile.presets': 'المسبقة',
    'mobile.aiStudio': 'الذكاء',
    'mobile.templates': 'القوالب',
    'mobile.projects': 'المشاريع',
    'mobile.gallery': 'المعرض',
    'mobile.tools': 'الأدوات',
    'mobile.adjust': 'ضبط',
    'mobile.layers': 'الطبقات',
    'mobile.history': 'السجل',
    'studio.vertexEditor': 'وضع تعديل الرؤوس',
    'studio.localVault': 'خزنة المشاريع المحلية',
    'studio.viewfinder': 'محدد مشهد الاستوديو',
    'studio.videoExtractor': 'استخراج الفيديو إلى طبقات',
    'studio.mockup3d': 'نموذج منتج ثلاثي الأبعاد',
    'studio.offlineBundle': 'حزمة غير متصلة (.pmpack)',
    'studio.guidedLessons': 'دروس إرشادية',
    'studio.smartGuides': 'أدلة ذكية',
    'studio.flattenPolygon': 'تحويل إلى مضلع',
    'studio.gridSnap': 'محاذاة للشبكة',
  },
};

export function translate(lang: AppLanguage, key: TranslationKey): string {
  return DICTIONARIES[lang]?.[key] ?? DICTIONARIES.en[key] ?? key;
}

export function getLanguageDir(lang: AppLanguage): 'ltr' | 'rtl' {
  return lang === 'ar' ? 'rtl' : 'ltr';
}
