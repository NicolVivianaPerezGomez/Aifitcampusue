# Despliegue PWA con HTTPS

La PWA de Pausas Activas debe publicarse bajo **HTTPS** en producción para que el Service Worker y Web Push funcionen fuera de `localhost`.

## Arquitectura

```text
Usuario → Nginx (HTTPS) → Angular PWA (dist/.../browser)
                        → /api → Node.js hexagonal → PostgreSQL
```

## Variables de entorno (backend)

```env
FRONTEND_URL=https://tudominio.com
FRONTEND_URLS=https://www.tudominio.com
AZURE_REDIRECT_URI=https://api.tudominio.com/api/auth/microsoft/callback
```

En Azure AD agrega el redirect URI de producción.

## Nginx (ejemplo)

```nginx
server {
    listen 443 ssl http2;
    server_name tudominio.com;

    ssl_certificate     /etc/letsencrypt/live/tudominio.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/tudominio.com/privkey.pem;

    root /var/www/pausas-activas/browser;
    index index.html;

    location /api/ {
        proxy_pass http://127.0.0.1:4000/api/;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-Proto https;
        proxy_set_header Authorization $http_authorization;
    }

    location /uploads/ {
        proxy_pass http://127.0.0.1:4000/uploads/;
    }

    location / {
        try_files $uri $uri/ /index.html;
    }

    location = /ngsw-worker.js {
        add_header Cache-Control "no-cache";
    }
    location = /ngsw.json {
        add_header Cache-Control "no-cache";
    }
    location = /manifest.webmanifest {
        add_header Cache-Control "no-cache";
    }
    location = /index.html {
        add_header Cache-Control "no-cache";
    }
}

server {
    listen 80;
    server_name tudominio.com;
    return 301 https://$host$request_uri;
}
```

## Build frontend producción

```bash
cd frontend
npm run build
# publicar dist/Pausas-activas-frontend/browser
```

## Checklist

- [ ] Certificado SSL válido
- [ ] `FRONTEND_URL` = dominio HTTPS
- [ ] Redirect Azure actualizado
- [ ] Lighthouse PWA en verde
