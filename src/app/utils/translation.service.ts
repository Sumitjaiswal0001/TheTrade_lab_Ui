import { Injectable } from '@angular/core';
import { BehaviorSubject, Observable } from 'rxjs';

export interface LanguageOption {
  code: string;
  label: string;
  flag: string;
}

@Injectable({
  providedIn: 'root'
})
export class TranslationService {
  public static readonly LANGUAGES: LanguageOption[] = [
    { code: 'EN', label: 'English', flag: '🇬🇧' },
    { code: 'ES', label: 'Español', flag: '🇪🇸' },
    { code: 'DE', label: 'Deutsch', flag: '🇩🇪' },
    { code: 'FR', label: 'Français', flag: '🇫🇷' },
    { code: 'HI', label: 'हिन्दी', flag: '🇮🇳' }
  ];

  private currentLangSubject = new BehaviorSubject<string>('EN');
  public currentLang$: Observable<string> = this.currentLangSubject.asObservable();

  private dictionary: { [key: string]: { [lang: string]: string } } = {
    // Platform & Navigation
    'Dashboard': {
      'EN': 'Dashboard',
      'ES': 'Tablero',
      'DE': 'Dashboard',
      'FR': 'Tableau de bord',
      'HI': 'डैशबोर्ड'
    },
    'FTMate': {
      'EN': 'FTMate',
      'ES': 'FTMate',
      'DE': 'FTMate',
      'FR': 'FTMate',
      'HI': 'एफटीमेट (AI)'
    },
    'TRADING': {
      'EN': 'TRADING',
      'ES': 'TRADING',
      'DE': 'HANDEL',
      'FR': 'TRADING',
      'HI': 'ट्रेडिंग'
    },
    'Accounts': {
      'EN': 'Accounts',
      'ES': 'Cuentas',
      'DE': 'Konten',
      'FR': 'Comptes',
      'HI': 'ट्रेडिंग खाते'
    },
    'AI Chart Terminal': {
      'EN': 'AI Chart Terminal',
      'ES': 'Terminal de Gráficos IA',
      'DE': 'KI-Chart-Terminal',
      'FR': 'Terminal Graphique IA',
      'HI': 'एआई चार्ट टर्मिनल'
    },
    'Contracts & Risk': {
      'EN': 'Contracts & Risk',
      'ES': 'Contratos y Riesgo',
      'DE': 'Verträge & Risiko',
      'FR': 'Contrats et Risque',
      'HI': 'अनुबंध और जोखिम'
    },
    'AI Replay & Backtest': {
      'EN': 'AI Replay & Backtest',
      'ES': 'Reproducción y Backtest IA',
      'DE': 'KI-Replay & Backtest',
      'FR': 'Replay et Backtest IA',
      'HI': 'एआई रिप्ले और बैकटेस्ट'
    },
    'Replay Studio': {
      'EN': 'Replay Studio',
      'ES': 'Estudio de Reproducción',
      'DE': 'Replay-Studio',
      'FR': 'Studio Replay',
      'HI': 'रिप्ले स्टूडियो'
    },
    'JOURNAL': {
      'EN': 'JOURNAL',
      'ES': 'DIARIO',
      'DE': 'JOURNAL',
      'FR': 'JOURNAL',
      'HI': 'ट्रेड जर्नल'
    },
    'Overview': {
      'EN': 'Overview',
      'ES': 'Visión General',
      'DE': 'Übersicht',
      'FR': 'Aperçu',
      'HI': 'अवलोकन'
    },
    'Trade Log': {
      'EN': 'Trade Log',
      'ES': 'Registro de Operaciones',
      'DE': 'Trade-Protokoll',
      'FR': 'Journal des Trades',
      'HI': 'ट्रेड लॉग'
    },
    'Trade Notes': {
      'EN': 'Trade Notes',
      'ES': 'Notas de Operaciones',
      'DE': 'Trade-Notizen',
      'FR': 'Notes de Trading',
      'HI': 'ट्रेड नोट्स'
    },
    'Reports': {
      'EN': 'Reports',
      'ES': 'Informes',
      'DE': 'Berichte',
      'FR': 'Rapports',
      'HI': 'रिपोर्ट्स'
    },
    'ADMIN & ACCESS': {
      'EN': 'ADMIN & ACCESS',
      'ES': 'ADMINISTRACIÓN Y ACCESO',
      'DE': 'ADMIN & ZUGANG',
      'FR': 'ADMIN & ACCÈS',
      'HI': 'व्यवस्थापक और पहुंच'
    },
    'Roles & Responsibilities': {
      'EN': 'Roles & Responsibilities',
      'ES': 'Roles y Responsabilidades',
      'DE': 'Rollen & Verantwortlichkeiten',
      'FR': 'Rôles & Responsabilités',
      'HI': 'भूमिका और अनुमतियां'
    },
    'Manage Page Group': {
      'EN': 'Manage Page Group',
      'ES': 'Gestionar Grupo de Páginas',
      'DE': 'Seitengruppen verwalten',
      'FR': 'Gérer le Groupe de Pages',
      'HI': 'पेज समूह प्रबंधन'
    },
    'Manage Page': {
      'EN': 'Manage Page',
      'ES': 'Gestionar Página',
      'DE': 'Seiten verwalten',
      'FR': 'Gérer les Pages',
      'HI': 'पेज प्रबंधन'
    },
    'Manage Role': {
      'EN': 'Manage Role',
      'ES': 'Gestionar Rol',
      'DE': 'Rollen verwalten',
      'FR': 'Gérer les Rôles',
      'HI': 'भूमिका प्रबंधन'
    },
    'Manage Menu': {
      'EN': 'Manage Menu',
      'ES': 'Gestionar Menú',
      'DE': 'Menüs verwalten',
      'FR': 'Gérer les Menus',
      'HI': 'मेनू प्रबंधन'
    },
    'Manage Role Menu': {
      'EN': 'Manage Role Menu',
      'ES': 'Gestionar Menú de Roles',
      'DE': 'Rollenmenüs verwalten',
      'FR': 'Gérer Menu de Rôle',
      'HI': 'भूमिका मेनू प्रबंधन'
    },
    'Manage Staff': {
      'EN': 'Manage Staff',
      'ES': 'Gestionar Personal',
      'DE': 'Mitarbeiter verwalten',
      'FR': 'Gérer le Personnel',
      'HI': 'स्टाफ प्रबंधन'
    },
    'Manage Staff Login': {
      'EN': 'Manage Staff Login',
      'ES': 'Gestionar Inicio de Sesión',
      'DE': 'Mitarbeiter-Login verwalten',
      'FR': 'Gérer Connexion Personnel',
      'HI': 'लॉगिन प्रबंधन'
    },
    // Top Bar & Common Actions
    'Search placeholder': {
      'EN': 'Search platform, symbols, tools...',
      'ES': 'Buscar plataforma, símbolos, herramientas...',
      'DE': 'Plattform, Symbole, Tools suchen...',
      'FR': 'Rechercher plateforme, symboles, outils...',
      'HI': 'प्लेटफ़ॉर्म, सिंबल, टूल्स खोजें...'
    },
    'Notifications': {
      'EN': 'Notifications',
      'ES': 'Notificaciones',
      'DE': 'Benachrichtigungen',
      'FR': 'Notifications',
      'HI': 'सूचनाएं'
    },
    'Mark all read': {
      'EN': 'Mark all read',
      'ES': 'Marcar todo como leído',
      'DE': 'Alle als gelesen markieren',
      'FR': 'Tout marquer comme lu',
      'HI': 'सभी पढ़ी गईं चिह्नित करें'
    },
    'Change Password': {
      'EN': 'Change Password',
      'ES': 'Cambiar Contraseña',
      'DE': 'Passwort ändern',
      'FR': 'Changer le Mot de Passe',
      'HI': 'पासवर्ड बदलें'
    },
    'Sign Out': {
      'EN': 'Sign Out',
      'ES': 'Cerrar Sesión',
      'DE': 'Abmelden',
      'FR': 'Déconnexion',
      'HI': 'साइन आउट'
    },
    'Talk to FTMate': {
      'EN': 'Talk to FTMate',
      'ES': 'Hablar con FTMate',
      'DE': 'Mit FTMate sprechen',
      'FR': 'Parler à FTMate',
      'HI': 'एफटीमेट से बात करें'
    },
    'Administration': {
      'EN': 'Administration',
      'ES': 'Administración',
      'DE': 'Verwaltung',
      'FR': 'Administration',
      'HI': 'प्रशासन'
    },
    'Trading Lab': {
      'EN': 'Trading Lab',
      'ES': 'Laboratorio de Trading',
      'DE': 'Trading-Labor',
      'FR': 'Laboratoire de Trading',
      'HI': 'ट्रेडिंग लैब'
    },
    'Roles': {
      'EN': 'Roles',
      'ES': 'Roles',
      'DE': 'Rollen',
      'FR': 'Rôles',
      'HI': 'भूमिकाएं'
    },
    'Users': {
      'EN': 'Users',
      'ES': 'Usuarios',
      'DE': 'Benutzer',
      'FR': 'Utilisateurs',
      'HI': 'उपयोगकर्ता'
    },
    'Menus': {
      'EN': 'Menus',
      'ES': 'Menús',
      'DE': 'Menüs',
      'FR': 'Menus',
      'HI': 'मेनू'
    },
    'Submit': {
      'EN': 'Submit',
      'ES': 'Enviar',
      'DE': 'Absenden',
      'FR': 'Soumettre',
      'HI': 'जमा करें'
    },
    'Home': {
      'EN': 'Home',
      'ES': 'Inicio',
      'DE': 'Startseite',
      'FR': 'Accueil',
      'HI': 'होम'
    },
    'Settings': {
      'EN': 'Settings',
      'ES': 'Ajustes',
      'DE': 'Einstellungen',
      'FR': 'Paramètres',
      'HI': 'सेटिंग्स'
    },
    'Create': {
      'EN': 'Create',
      'ES': 'Crear',
      'DE': 'Erstellen',
      'FR': 'Créer',
      'HI': 'बनाएं'
    },
    'Edit': {
      'EN': 'Edit',
      'ES': 'Editar',
      'DE': 'Bearbeiten',
      'FR': 'Modifier',
      'HI': 'संपादित करें'
    },
    'Delete': {
      'EN': 'Delete',
      'ES': 'Eliminar',
      'DE': 'Löschen',
      'FR': 'Supprimer',
      'HI': 'हटाएं'
    },
    'Trade Journal': {
      'EN': 'Trade Journal',
      'ES': 'Diario de Trading',
      'DE': 'Handelstagebuch',
      'FR': 'Journal de Trading',
      'HI': 'ट्रेड जर्नल'
    },
    'Risk Manager': {
      'EN': 'Risk Manager',
      'ES': 'Gestor de Riesgo',
      'DE': 'Risikomanager',
      'FR': 'Gestionnaire de Risque',
      'HI': 'जोखिम प्रबंधक'
    },
    'Trader Area': {
      'EN': 'Trader Area',
      'ES': 'Área de Trader',
      'DE': 'Trader-Bereich',
      'FR': 'Espace Trader',
      'HI': 'ट्रेडर क्षेत्र'
    },
    'Roles & Responsibilties': {
      'EN': 'Roles & Responsibilities',
      'ES': 'Roles y Responsabilidades',
      'DE': 'Rollen & Verantwortlichkeiten',
      'FR': 'Rôles & Responsabilités',
      'HI': 'भूमिकाएं और अनुमतियां'
    },
    'Trading Performance Analytics': {
      'EN': 'Trading Performance Analytics',
      'ES': 'Análisis de Rendimiento de Trading',
      'DE': 'Trading-Performance-Analyse',
      'FR': 'Analyse des Performances de Trading',
      'HI': 'ट्रेडिंग प्रदर्शन विश्लेषण'
    },
    'Consolidated Portfolio & Multi-Account Overview': {
      'EN': 'Consolidated Portfolio & Multi-Account Overview',
      'ES': 'Cartera Consolidada y Resumen Multi-Cuenta',
      'DE': 'Konsolidiertes Portfolio & Multi-Konto-Übersicht',
      'FR': 'Portefeuille Consolidé & Vue Multi-Comptes',
      'HI': 'समेकित पोर्टफोलियो और बहु-खाता अवलोकन'
    },
    'Balance': {
      'EN': 'Balance',
      'ES': 'Saldo',
      'DE': 'Guthaben',
      'FR': 'Solde',
      'HI': 'शेष राशि (बैलेंस)'
    },
    'Equity': {
      'EN': 'Equity',
      'ES': 'Equidad',
      'DE': 'Eigenkapital',
      'FR': 'Fonds Propres',
      'HI': 'इक्विटी'
    },
    'Net Realized P&L': {
      'EN': 'Net Realized P&L',
      'ES': 'P&L Neto Realizado',
      'DE': 'Netto realisierter G&V',
      'FR': 'P&L Net Réalisé',
      'HI': 'शुद्ध अर्जित लाभ/हानि'
    },
    'Trade Win Rate': {
      'EN': 'Trade Win Rate',
      'ES': 'Tasa de Ganancia de Trades',
      'DE': 'Trade-Gewinnrate',
      'FR': 'Taux de Victoire des Trades',
      'HI': 'ट्रेड जीत दर (Win Rate)'
    },
    'Daily Win Rate': {
      'EN': 'Daily Win Rate',
      'ES': 'Tasa de Ganancia Diaria',
      'DE': 'Tägliche Gewinnrate',
      'FR': 'Taux de Victoire Quotidien',
      'HI': 'दैनिक जीत दर'
    },
    'Average R:R': {
      'EN': 'Average R:R',
      'ES': 'R:R Promedio',
      'DE': 'Durchschnittliches R:R',
      'FR': 'R:R Moyen',
      'HI': 'औसत जोखिम-प्रतिफल (R:R)'
    },
    'Profit Factor': {
      'EN': 'Profit Factor',
      'ES': 'Factor de Beneficio',
      'DE': 'Profitfaktor',
      'FR': 'Facteur de Profit',
      'HI': 'लाभ कारक (Profit Factor)'
    },
    'Total Trades': {
      'EN': 'Total Trades',
      'ES': 'Total de Operaciones',
      'DE': 'Trades Gesamt',
      'FR': 'Total des Trades',
      'HI': 'कुल ट्रेड्स'
    },
    'Average Win': {
      'EN': 'Average Win',
      'ES': 'Ganancia Promedio',
      'DE': 'Durchschnittlicher Gewinn',
      'FR': 'Gain Moyen',
      'HI': 'औसत लाभ'
    },
    'Average Loss': {
      'EN': 'Average Loss',
      'ES': 'Pérdida Promedio',
      'DE': 'Durchschnittlicher Verlust',
      'FR': 'Perte Moyenne',
      'HI': 'औसत हानि'
    },
    'Best Trade': {
      'EN': 'Best Trade',
      'ES': 'Mejor Operación',
      'DE': 'Bester Trade',
      'FR': 'Meilleur Trade',
      'HI': 'सर्वश्रेष्ठ ट्रेड'
    },
    'Current Streak': {
      'EN': 'Current Streak',
      'ES': 'Racha Actual',
      'DE': 'Aktuelle Serie',
      'FR': 'Série Actuelle',
      'HI': 'वर्तमान लकीर (Streak)'
    },
    'Cumulative Portfolio Equity Curve': {
      'EN': 'Cumulative Portfolio Equity Curve',
      'ES': 'Curva Acumulada de Capital de la Cartera',
      'DE': 'Kumulative Portfolio-Eigenkapitalkurve',
      'FR': 'Courbe Cumulative des Fonds Propres du Portefeuille',
      'HI': 'संचयी पोर्टफोलियो इक्विटी वक्र'
    },
    'All Time': {
      'EN': 'All Time',
      'ES': 'Todo el Tiempo',
      'DE': 'Gesamte Zeit',
      'FR': 'Tout le Temps',
      'HI': 'सभी समय (All Time)'
    },
    'Consistency': {
      'EN': 'Consistency',
      'ES': 'Consistencia',
      'DE': 'Konsistenz',
      'FR': 'Régularité',
      'HI': 'संगति (Consistency)'
    },
    'Day Statistics': {
      'EN': 'Day Statistics',
      'ES': 'Estadísticas del Día',
      'DE': 'Tagesstatistiken',
      'FR': 'Statistiques Journalières',
      'HI': 'दिन के आंकड़े'
    },
    'Trade Statistics': {
      'EN': 'Trade Statistics',
      'ES': 'Estadísticas de Operaciones',
      'DE': 'Handelsstatistiken',
      'FR': 'Statistiques de Trading',
      'HI': 'ट्रेड आंकड़े'
    },
    'Winning days': {
      'EN': 'Winning days',
      'ES': 'Días ganadores',
      'DE': 'Gewinntage',
      'FR': 'Jours gagnants',
      'HI': 'जीतने वाले दिन'
    },
    'Losing days': {
      'EN': 'Losing days',
      'ES': 'Días perdedores',
      'DE': 'Verlusttage',
      'FR': 'Jours perdants',
      'HI': 'हारने वाले दिन'
    },
    'Breakeven days': {
      'EN': 'Breakeven days',
      'ES': 'Días de equilibrio',
      'DE': 'Break-Even-Tage',
      'FR': 'Jours à l\'équilibre',
      'HI': 'बराबर (Breakeven) दिन'
    },
    'Average daily P&L': {
      'EN': 'Average daily P&L',
      'ES': 'P&L diario promedio',
      'DE': 'Durchschnittlicher täglicher G&V',
      'FR': 'P&L moyen quotidien',
      'HI': 'औसत दैनिक लाभ/हानि'
    },
    'Largest profitable day': {
      'EN': 'Largest profitable day',
      'ES': 'Día más rentable',
      'DE': 'Größter Gewinntag',
      'FR': 'Jour le plus profitable',
      'HI': 'सबसे बड़ा लाभदायक दिन'
    },
    'Largest losing day': {
      'EN': 'Largest losing day',
      'ES': 'Día con mayor pérdida',
      'DE': 'Größter Verlusttag',
      'FR': 'Pire journée de perte',
      'HI': 'सबसे बड़ा नुकसान का दिन'
    }
  };

  constructor() {
    try {
      const saved = localStorage.getItem('mytradelab_lang');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && parsed.code) {
          this.currentLangSubject.next(parsed.code);
        }
      }
    } catch {}
  }

  public get currentLang(): string {
    return this.currentLangSubject.value;
  }

  public setLanguage(code: string): void {
    if (TranslationService.LANGUAGES.some(l => l.code === code)) {
      this.currentLangSubject.next(code);
      this.applyGoogleTranslate(code);
    }
  }

  public translate(key: string): string {
    if (!key) return '';
    const cleanKey = String(key).trim();
    const lang = this.currentLang;
    if (this.dictionary[cleanKey] && this.dictionary[cleanKey][lang]) {
      return this.dictionary[cleanKey][lang];
    }
    // Case-insensitive fallback
    const lowerKey = cleanKey.toLowerCase();
    for (const dictKey of Object.keys(this.dictionary)) {
      if (dictKey.toLowerCase() === lowerKey) {
        return this.dictionary[dictKey][lang] || cleanKey;
      }
    }
    return cleanKey;
  }

  /**
   * Seamlessly applies Google Translate to translate full page DOM including tables and dynamic forms
   */
  private applyGoogleTranslate(langCode: string): void {
    const target = langCode.toLowerCase();
    
    // Set cookie for Google Translate
    if (target === 'en') {
      document.cookie = 'googtrans=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/;';
      if (window.location.hostname && window.location.hostname !== 'localhost') {
        document.cookie = 'googtrans=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/; domain=' + window.location.hostname;
      }
      const el = document.querySelector('.goog-te-combo') as HTMLSelectElement;
      if (el) {
        el.value = 'en';
        el.dispatchEvent(new Event('change'));
      }
      return;
    }

    const cookieVal = `/en/${target}`;
    document.cookie = `googtrans=${cookieVal}; path=/;`;
    if (window.location.hostname && window.location.hostname !== 'localhost') {
      document.cookie = `googtrans=${cookieVal}; path=/; domain=${window.location.hostname};`;
    }

    const el = document.querySelector('.goog-te-combo') as HTMLSelectElement;
    if (el) {
      el.value = target;
      el.dispatchEvent(new Event('change'));
    } else {
      this.injectGoogleTranslateScript(target);
    }
  }

  private injectGoogleTranslateScript(target: string): void {
    if (document.getElementById('google-translate-script')) return;

    (window as any).googleTranslateElementInit = () => {
      new (window as any).google.translate.TranslateElement({
        pageLanguage: 'en',
        includedLanguages: 'en,es,de,fr,hi',
        autoDisplay: false
      }, 'google_translate_element');

      setTimeout(() => {
        const combo = document.querySelector('.goog-te-combo') as HTMLSelectElement;
        if (combo) {
          combo.value = target;
          combo.dispatchEvent(new Event('change'));
        }
      }, 300);
    };

    const s = document.createElement('script');
    s.id = 'google-translate-script';
    s.src = 'https://translate.google.com/translate_a/element.js?cb=googleTranslateElementInit';
    s.async = true;
    document.body.appendChild(s);
  }
}
