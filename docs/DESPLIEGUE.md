# Ramas, CI/CD y despliegue

## 1. Ramas

| Rama | Uso | Qué corre |
|---|---|---|
| `feature/*` | Trabajo diario | CI al abrir el PR |
| `dev` | Integración y pruebas | CI en cada PR y push |
| `main` | Producción | CI + despliegue |

GitHub Free no hace cumplir la protección de ramas en repositorios privados (confírmalo en *Settings → Branches*).
Sigan la regla como acuerdo: nadie hace push directo a `main`.

## 2. Límites gratuitos de GitHub Actions (repositorio privado, plan Free)

- Cómputo incluido: US$12 al mes, unos 2.000 minutos de Linux estándar (US$0,006/min).
- Artefactos y Packages: 500 MB. Caché: 10 GB por repositorio. El cupo se reinicia cada ciclo de facturación.
- Sin medio de pago, los workflows se bloquean al agotar el cupo: no hay cobro. Si hay tarjeta registrada,
  crea un presupuesto de US$0 con *stop usage* en *Settings → Billing → Budgets*.
- En repositorios públicos los runners estándar son gratuitos.
- Fuente: https://docs.github.com/en/billing/concepts/product-billing/github-actions

Para ahorrar: se ignoran cambios solo de documentación, se cancelan ejecuciones superadas y las imágenes Docker
solo se construyen en PR hacia `main` y en el despliegue.

## 3. Google Cloud (una sola vez)

Ejecuta en tu terminal, con la facturación activa. **Crean recursos en tu proyecto.**

```bash
export PROJECT_ID=tu-proyecto REGION=us-central1 REPO=sij
export GH_REPO=bycristianoc/DL-segmentacion-asi-rm
gcloud auth login && gcloud config set project $PROJECT_ID
PROJECT_NUMBER=$(gcloud projects describe $PROJECT_ID --format='value(projectNumber)')

gcloud services enable run.googleapis.com artifactregistry.googleapis.com iamcredentials.googleapis.com sts.googleapis.com
gcloud artifacts repositories create $REPO --repository-format=docker --location=$REGION

gcloud iam service-accounts create sij-deploy
gcloud iam service-accounts create sij-runtime      # sin permisos: la API no usa otros servicios
DEPLOY=sij-deploy@$PROJECT_ID.iam.gserviceaccount.com
RUNTIME=sij-runtime@$PROJECT_ID.iam.gserviceaccount.com

gcloud projects add-iam-policy-binding $PROJECT_ID --member=serviceAccount:$DEPLOY --role=roles/run.admin
gcloud artifacts repositories add-iam-policy-binding $REPO --location=$REGION \
  --member=serviceAccount:$DEPLOY --role=roles/artifactregistry.writer
gcloud iam service-accounts add-iam-policy-binding $RUNTIME \
  --member=serviceAccount:$DEPLOY --role=roles/iam.serviceAccountUser

gcloud iam workload-identity-pools create github --location=global
gcloud iam workload-identity-pools providers create-oidc github-oidc \
  --location=global --workload-identity-pool=github \
  --issuer-uri=https://token.actions.githubusercontent.com \
  --attribute-mapping='google.subject=assertion.sub,attribute.repository=assertion.repository' \
  --attribute-condition="assertion.repository=='$GH_REPO' && assertion.ref=='refs/heads/main'"
gcloud iam service-accounts add-iam-policy-binding $DEPLOY --role=roles/iam.workloadIdentityUser \
  --member="principalSet://iam.googleapis.com/projects/$PROJECT_NUMBER/locations/global/workloadIdentityPools/github/attribute.repository/$GH_REPO"

echo "GCP_WIF_PROVIDER=projects/$PROJECT_NUMBER/locations/global/workloadIdentityPools/github/providers/github-oidc"
```

Configura además un presupuesto con alertas en *Billing → Budgets & alerts* (avisa, no corta el gasto).
Cada despliegue guarda una imagen nueva: borra las antiguas o define una política de limpieza.

## 4. Vercel (una sola vez)

```bash
cd web
npx vercel@68.0.0 login
npx vercel@68.0.0 link          # crea web/.vercel/project.json (no se versiona)
```

- `orgId` y `projectId` salen de `web/.vercel/project.json`.
- En el proyecto de Vercel define `NEXT_PUBLIC_API_URL` (entorno *Production*) con la URL de Cloud Run.
- Deja *Root Directory* vacío: el workflow ya ejecuta la CLI desde `web/`.
- Crea un token en *Account Settings → Tokens*.
- Hobby es solo para uso no comercial. En repositorios privados puede rechazar despliegues de commits cuyo autor
  no sea el dueño de la cuenta: haz los merges con tu cuenta.

## 5. Variables en GitHub

*Settings → Secrets and variables → Actions*

| Tipo | Nombre | Ejemplo |
|---|---|---|
| Variable | `GCP_PROJECT_ID` | `tu-proyecto` |
| Variable | `GCP_REGION` | `us-central1` |
| Variable | `GCP_AR_REPO` | `sij` |
| Variable | `GCP_WIF_PROVIDER` | salida del paso 3 |
| Variable | `GCP_DEPLOY_SA` | `sij-deploy@tu-proyecto.iam.gserviceaccount.com` |
| Variable | `GCP_RUNTIME_SA` | `sij-runtime@tu-proyecto.iam.gserviceaccount.com` |
| Variable | `ALLOWED_ORIGINS` | `https://tu-app.vercel.app` |
| Variable | `VERCEL_ORG_ID` | `orgId` |
| Variable | `VERCEL_PROJECT_ID` | `projectId` |
| **Secret** | `VERCEL_TOKEN` | token de Vercel |

Mientras falten `GCP_PROJECT_ID` o `VERCEL_PROJECT_ID`, ese despliegue se omite sin fallar.

**Orden del primer despliegue:** variables de GCP → despliegue de la API → copiar su URL a
`NEXT_PUBLIC_API_URL` → variables de Vercel → *Actions → Deploy → Run workflow* → poner la URL final de Vercel
en `ALLOWED_ORIGINS` y volver a ejecutar.

## 6. Datos de pacientes

La API queda pública (`--allow-unauthenticated`). No cargar estudios reales sin anonimización y autorización.
