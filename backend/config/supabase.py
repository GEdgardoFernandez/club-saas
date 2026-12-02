import os
from supabase import create_client, Client

# Levantamos las credenciales desde las variables de entorno (.env)
SUPABASE_URL = os.getenv("SUPABASE_URL")
SUPABASE_KEY = os.getenv("SUPABASE_KEY") # Usar la anon key o service_role dependiendo de tus políticas RLS

if not SUPABASE_URL or not SUPABASE_KEY:
    print("\n⚠️  [Supabase Warning]: Faltan las variables SUPABASE_URL o SUPABASE_KEY en el archivo .env\n")

# Inicializamos el cliente global
supabase_client: Client = create_client(SUPABASE_URL, SUPABASE_KEY)