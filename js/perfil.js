let perfilTieneBanda = false;
let datosBandaCargados = false;
/* ============================================================
   LÓGICA DE PERFIL VINCULADA A BASE DE DATOS (Jaime Rubiales)
   ============================================================ */

document.addEventListener('DOMContentLoaded', () => {
    cargarDatosPerfil();

    // Listener para previsualizar la imagen antes de subirla
    document.getElementById('input-avatar').addEventListener('change', function(e) {
        const file = e.target.files[0];
        if (file) {
            const reader = new FileReader();
            reader.onload = (event) => {
                document.getElementById('avatar-preview').src = event.target.result;
            };
            reader.readAsDataURL(file);
        }
    });
});

async function cargarDatosPerfil() {
    const { data: { session } } = await clienteSupabase.auth.getSession();
    if (!session) return window.location.href = "login.html";

    const user = session.user;

    // Obtener datos actuales del perfil
    const { data: perfil, error } = await clienteSupabase
        .from('perfiles')
        .select('*')
        .eq('id', user.id)
        .maybeSingle();

    if (error) { alert('No se ha podido cargar el perfil: ' + error.message); return; }
    perfilTieneBanda = perfil?.es_musico === true || perfil?.rol === 'musico';
    document.getElementById('perfil-banda').hidden = !perfilTieneBanda;
    if (perfilTieneBanda) {
        document.getElementById('perfil-volver').href = 'musicos.html';
        document.getElementById('perfil-volver').textContent = 'Volver al portal';
        try {
            const filas = await JCBanda.query('banda_fichas', q => q.eq('usuario_id',user.id));
            const ficha = filas[0];
            datosBandaCargados = true;
            document.getElementById('perf-nombre-real').value = ficha?.nombre || '';
            document.getElementById('perf-instrumento').value = ficha?.instrumento || '';
            document.getElementById('perf-incorporacion').value = ficha?.incorporacion || '';
            if(location.hash==='#perfil-banda') requestAnimationFrame(()=>document.getElementById('perfil-banda').scrollIntoView({block:'start'}));
        } catch (e) { alert('No se ha podido cargar la ficha musical: ' + e.message); }
    }
    if (perfil) {
        document.getElementById('perf-nombre').value = perfil.username || "";
        document.getElementById('perf-bio').value = perfil.descripcion || "";
        document.getElementById('perf-marcha').value = perfil.marcha_favorita || "";
        const intereses = Array.isArray(perfil.intereses_musicales) ? perfil.intereses_musicales : [];
        document.querySelectorAll('[name="intereses-musicales"]').forEach((campo) => {
            campo.checked = intereses.includes(campo.value);
        });
        document.getElementById('perf-notif-comentarios').checked = perfil.notificar_comentarios !== false;
        document.getElementById('perf-notif-valoraciones').checked = perfil.notificar_valoraciones !== false;
        if (perfil.avatar_url) {
            document.getElementById('avatar-preview').src = perfil.avatar_url;
        }
    }
}

// Optimiza únicamente nuevas fotos de perfil. No modifica imágenes anteriores.
async function optimizarAvatarParaSubida(archivo) {
    if (!archivo || !/^image\/(jpeg|png|webp)$/i.test(archivo.type)) return archivo;
    try {
        const imagen = await createImageBitmap(archivo);
        const escala = Math.min(1, 960 / Math.max(imagen.width, imagen.height));
        if (escala === 1 && archivo.size <= 250 * 1024) {
            imagen.close?.();
            return archivo;
        }
        const lienzo = document.createElement('canvas');
        lienzo.width = Math.max(1, Math.round(imagen.width * escala));
        lienzo.height = Math.max(1, Math.round(imagen.height * escala));
        lienzo.getContext('2d').drawImage(imagen, 0, 0, lienzo.width, lienzo.height);
        imagen.close?.();
        const blob = await new Promise(resolve => lienzo.toBlob(resolve, 'image/webp', 0.82));
        if (!blob || blob.type !== 'image/webp' || blob.size >= archivo.size) return archivo;
        return new File([blob], archivo.name.replace(/\.[^.]+$/, '') + '.webp', { type: 'image/webp' });
    } catch (error) {
        console.warn('Se conserva la imagen original al no poder optimizarla.', error);
        return archivo;
    }
}

async function guardarPerfil() {
    const { data: { session } } = await clienteSupabase.auth.getSession();
    if (!session) return;
    
    const user = session.user;
    if (perfilTieneBanda && !datosBandaCargados) { alert('Recarga el perfil antes de guardar la ficha musical.'); return; }
    const incorporacion = document.getElementById('perf-incorporacion').value.trim();
    if (perfilTieneBanda && incorporacion && (!/^\d{4}$/.test(incorporacion) || Number(incorporacion) < 1852 || Number(incorporacion) > 2100)) { alert('Introduce un año de incorporación válido, entre 1852 y 2100, o deja el campo vacío.'); return; }
    const btn = document.getElementById('btn-guardar-perfil');
    const inputArchivo = document.getElementById('input-avatar').files[0];
    
    try {
        btn.innerText = "GUARDANDO...";
        btn.disabled = true;

        let url_avatar = document.getElementById('avatar-preview').src;

        // 1. GESTIÓN DE SUBIDA DE IMAGEN (Si hay archivo nuevo)
        if (inputArchivo) {
            const archivoSubida = await optimizarAvatarParaSubida(inputArchivo);
            const fileExt = archivoSubida.name.split('.').pop();
            const fileName = `${user.id}_${Math.random()}.${fileExt}`;
            const filePath = `${fileName}`;

            const { error: uploadError } = await clienteSupabase.storage
                .from('avatars')
                .upload(filePath, archivoSubida, { contentType: archivoSubida.type, cacheControl: '31536000' });

            if (uploadError) throw uploadError;

            const { data: urlData } = clienteSupabase.storage
                .from('avatars')
                .getPublicUrl(filePath);
            
            url_avatar = urlData.publicUrl;
        }

        // 2. ACTUALIZACIÓN DE DATOS EN TABLA 'PERFILES'
        const updates = {
            id: user.id,
            username: document.getElementById('perf-nombre').value.trim(),
            descripcion: document.getElementById('perf-bio').value.trim(),
            marcha_favorita: document.getElementById('perf-marcha').value.trim(),
            intereses_musicales: [...document.querySelectorAll('[name="intereses-musicales"]:checked')].map((campo) => campo.value),
            notificar_comentarios: document.getElementById('perf-notif-comentarios').checked,
            notificar_valoraciones: document.getElementById('perf-notif-valoraciones').checked,
            avatar_url: url_avatar,
            updated_at: new Date()
        };

        const { error: upsertError } = await clienteSupabase
            .from('perfiles')
            .upsert(updates);

        if (upsertError) throw upsertError;

        if (perfilTieneBanda) {
            await JCBanda.rpc('perfil', {
                nombre: document.getElementById('perf-nombre-real').value.trim(),
                instrumento: document.getElementById('perf-instrumento').value.trim(),
                incorporacion
            });
        }
        alert("✅ Perfil actualizado correctamente.");
        window.location.href = perfilTieneBanda ? "musicos.html" : "../index.html";

    } catch (e) {
        alert("❌ Error al guardar: " + e.message);
    } finally {
        btn.innerText = "GUARDAR CAMBIOS";
        btn.disabled = false;
    }
}
