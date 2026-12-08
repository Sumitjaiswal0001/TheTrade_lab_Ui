import { Component, OnInit } from '@angular/core';

@Component({
  selector: 'app-root',
  template: '<router-outlet></router-outlet>',
})
export class AppComponent implements OnInit {
  title = 'MyTradeLab';

  ngOnInit(): void {
    try {
      const v2 = localStorage.getItem('mytradelab_theme_v2');
      let theme = localStorage.getItem('mytradelab_theme') || 'light';
      if (!v2) {
        theme = 'light';
        localStorage.setItem('mytradelab_theme', 'light');
        localStorage.setItem('mytradelab_theme_v2', '1');
      }
      document.documentElement.setAttribute('data-theme', theme);
      document.documentElement.classList.remove('theme-light', 'theme-dark');
      document.documentElement.classList.add(theme === 'light' ? 'theme-light' : 'theme-dark');
      document.body.classList.remove('theme-light', 'theme-dark');
      document.body.classList.add(theme === 'light' ? 'theme-light' : 'theme-dark');
    } catch (e) {}
  }
}
