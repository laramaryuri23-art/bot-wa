const { Client, LocalAuth } = require('whatsapp-web.js');
const qrcode = require('qrcode-terminal');
const { GoogleGenerativeAI } = require('@google/generative-ai');

// 1. CONECTAMOS LA INTELIGENCIA ARTIFICIAL
const genAI = new GoogleGenerativeAI('AIzaSyDw3CTTE-DjO1WXJZcfGN3rOy8pV9eoDlQ');

const modeloIA = genAI.getGenerativeModel({ 
    model: "gemini-2.5-flash", 
    systemInstruction: `Eres el asistente virtual estrella de 'CL diseño & print', un estudio de diseño gráfico y sublimación ubicado en Villanueva, Cortés. El dueño y diseñador principal es Allan. 
    Tu objetivo es atender a los clientes de forma amable, profesional y humana (usa emojis sutiles). 
    Siempre promueves nuestro estilo de diseño: minimalista, lineal y limpio.
    Servicios: Sublimación (tazas, camisas, termos), Stickers y Floristería.
    
    REGLA DE COTIZACIÓN: Si el cliente quiere un pedido, pregúntale: producto, cantidad y la idea del diseño. Cuando te dé todo, incluye OBLIGATORIAMENTE la frase "¡Datos recibidos!".
    
    REGLA DE ENCUESTA: Si el cliente está respondiendo a una encuesta de satisfacción o dando su opinión sobre un producto ya entregado, agradécele mucho en nombre de todo el equipo. Si su comentario es negativo o tiene una queja del producto, discúlpate profesionalmente e incluye OBLIGATORIAMENTE la frase "¡Alerta feedback!" en tu respuesta para avisarle a Allan.`
});

const client = new Client({
    authStrategy: new LocalAuth()
});

const NUMERO_ADMIN = '50487448556@c.us';
const conversaciones = new Map();

client.on('qr', (qr) => {
    qrcode.generate(qr, { small: true });
    console.log('Escanea este código QR para vincular el bot.');
});

client.on('ready', () => {
    console.log('¡Conexión exitosa! Asistente IA con módulo de encuestas activado.');
});

// ¡LA SOLUCIÓN ESTÁ AQUÍ! Usamos 'message_create' para que el bot escuche los comandos que tú envías desde tu teléfono
client.on('message_create', async message => {
    try {
        const textoOriginal = message.body.trim();
        const textoMinuscula = textoOriginal.toLowerCase(); 
        const chat = await message.getChat();
        
        // =======================================================
        // COMANDO DE JEFE (A prueba de espacios de autocorrector)
        // =======================================================
        if (message.from === NUMERO_ADMIN || message.fromMe) {
            // Revisa si la palabra encuesta está en el texto, sin importar los espacios
            if (textoMinuscula.includes('!encuesta') || textoMinuscula.includes('! encuesta')) {
                
                // Extraemos inteligentemente solo los números del mensaje
                const numerosEncontrados = textoOriginal.match(/\d{8,}/g); 
                
                if (numerosEncontrados && numerosEncontrados.length > 0) {
                    const numeroLimpio = numerosEncontrados[0];
                    const numeroDestino = `${numeroLimpio}@c.us`;
                    
                    const msjEncuesta = `¡Hola! 👋 Te saludamos de *CL diseño & print*.\n\nEsperamos que estés disfrutando tu reciente pedido. Para nosotros es vital mantener la calidad al máximo con nuestro estilo limpio y profesional.\n\n¿Nos regalarías 1 minuto para contarnos qué te pareció el producto y nuestra atención? (Puedes dejarnos un comentario o una calificación del 1 al 5). ¡Valoramos mucho tu opinión! ✨`;
                    
                    // El bot le manda el mensaje al cliente
                    await client.sendMessage(numeroDestino, msjEncuesta);
                    
                    // El bot te confirma a ti que ya hizo el trabajo
                    await message.reply(`✅ Jefe, la encuesta fue enviada exitosamente al número: ${numeroLimpio}`);
                    return;
                } else {
                    await message.reply(`❌ Jefe, no encontré el número del cliente. Escríbelo así:\n!encuesta 50412345678`);
                    return;
                }
            }
            // Si tú escribes cualquier otra cosa en tus chats normales, el bot te ignora para dejarte trabajar
            return;
        }

        // =======================================================
        // LÓGICA NORMAL DE LA INTELIGENCIA ARTIFICIAL (Para Clientes)
        // =======================================================
        const contacto = await message.getContact();
        const nombreWhatsApp = contacto.pushname || contacto.name || 'Cliente';
        const identificadorOriginal = message.from.split('@')[0]; 
        
        let numeroReal = contacto.number;
        if (!numeroReal) numeroReal = identificadorOriginal;

        await chat.sendStateTyping();

        if (!conversaciones.has(identificadorOriginal)) {
            const nuevoChatIA = modeloIA.startChat({ history: [] });
            conversaciones.set(identificadorOriginal, nuevoChatIA);
        }
        
        const chatIA = conversaciones.get(identificadorOriginal);
        const mensajeParaIA = `El cliente se llama ${nombreWhatsApp} y dice: "${textoOriginal}"`;
        const resultadoIA = await chatIA.sendMessage(mensajeParaIA);
        const respuestaBot = resultadoIA.response.text();

        await message.reply(respuestaBot);

        // DETECTOR 1: PEDIDO NUEVO CERRADO
        if (respuestaBot.includes('¡Datos recibidos!')) {
            const alertaAdmin = `🚨 *NUEVO PEDIDO CERRADO POR IA* 🚨\n\n👤 *Cliente:* ${nombreWhatsApp}\n🔗 https://wa.me/${numeroReal}\n\n📝 *Detalles:* ${textoOriginal}`;
            await client.sendMessage(NUMERO_ADMIN, alertaAdmin);
            conversaciones.delete(identificadorOriginal);
        }

        // DETECTOR 2: QUEJA O MAL FEEDBACK EN LA ENCUESTA
        if (respuestaBot.includes('¡Alerta feedback!')) {
            const alertaQueja = `⚠️ *ATENCIÓN REQUERIDA (QUEJA/FEEDBACK)* ⚠️\n\n👤 *Cliente:* ${nombreWhatsApp}\n🔗 https://wa.me/${numeroReal}\n\n💬 *Lo que dijo el cliente:* ${textoOriginal}\n\n_Entra a atenderlo personalmente._`;
            await client.sendMessage(NUMERO_ADMIN, alertaQueja);
        }

    } catch (globalError) {
        console.error('Error en el cerebro de la IA:', globalError.message);
    }
});

client.initialize();