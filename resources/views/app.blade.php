<!DOCTYPE html>
<html lang="{{ str_replace('_', '-', app()->getLocale()) }}">
    <head>
        {{-- Ground Station no-flash theme: a stored choice wins, otherwise the OS preference.
             Runs before any CSS paints. Keep the storage key in sync with
             resources/js/Components/Station/ThemeToggle.tsx (THEME_STORAGE_KEY). Without JS,
             <html> has no data-theme and theme.css follows prefers-color-scheme. --}}
        <script>(function(){try{var d=document.documentElement,k="neoessentials-dashboard-theme",m=window.matchMedia("(prefers-color-scheme: light)"),s=null;try{s=localStorage.getItem(k)}catch(e){}d.dataset.theme=s==="light"||s==="dark"?s:m.matches?"light":"dark";m.addEventListener("change",function(e){var c=null;try{c=localStorage.getItem(k)}catch(_){}if(c!=="light"&&c!=="dark")d.dataset.theme=e.matches?"light":"dark"})}catch(e){}})();</script>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1">
        <meta name="theme-color" media="(prefers-color-scheme: dark)" content="#0a0d12">
        <meta name="theme-color" media="(prefers-color-scheme: light)" content="#f3f1ea">
        <link rel="icon" href="/favicon.ico" sizes="any">
        <link rel="icon" type="image/png" href="/images/logo.png">

        {{-- Archivo (display, with the wdth axis), Public Sans (text), IBM Plex Mono (readouts). --}}
        <link rel="preconnect" href="https://fonts.googleapis.com">
        <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@62..125,100..900&family=Public+Sans:wght@400;500;600;700&family=IBM+Plex+Mono:wght@400;500;600&display=swap">

        <title inertia>{{ config('app.name', 'Laravel') }}</title>

        <!-- Scripts -->
        @routes
        @viteReactRefresh
        @vite(['resources/js/app.tsx', "resources/js/Pages/{$page['component']}.tsx"])
        @inertiaHead
    </head>
    <body class="font-sans antialiased">
        {{-- Static star chart: fixed, decorative, never moves. Shared by every page. --}}
        <div class="galaxy-bg" aria-hidden="true">
            <div class="galaxy-stars"></div>
            <div class="galaxy-marks"></div>
            <div class="galaxy-orbit"></div>
            <div class="galaxy-orbit galaxy-orbit--outer"></div>
        </div>
        @inertia
    </body>
</html>
