import { useState, useEffect, useRef } from 'react'
import './App.css'
import audioProcessorUrl from './audio-processor.js?url'

function App() {
  
  const [inputValue, setInputValue] = useState('')
  const [audioStream, setAudioStream] = useState(null)
  const socketRef = useRef(null)
  const audioContextRef = useRef(null)
  const nextStartTimeRef = useRef(0)

  useEffect(() => {
     // Connexion au serveur WebSocket C++
     // Attention: ws:// au lieu de http://
     const ws = new WebSocket('wss://returning-reactions-arena-functional.trycloudflare.com');
     ws.binaryType = "arraybuffer";
     
     ws.onopen = () => {
       console.log('Connecté au serveur WebSocket C++');
     };

     ws.onerror = (error) => {
       console.error('Erreur WebSocket:', error);
     };

     ws.onmessage = async (event) => {
       //console.log('Message reçu du serveur:', event.data);
       if (event.data instanceof ArrayBuffer) {
           // On suppose que le serveur renvoie du PCM 16-bit (Int16)
           // Il faut le convertir en Float32 pour le Web Audio API
           const int16Data = new Int16Array(event.data);
           const float32Data = new Float32Array(int16Data.length);
           
           for (let i = 0; i < int16Data.length; i++) {
               // Conversion Int16 -> Float32 (-1.0 à 1.0)
               float32Data[i] = int16Data[i] < 0 
                   ? int16Data[i] / 0x8000 
                   : int16Data[i] / 0x7FFF;
           }

           // Lecture audio (si le contexte audio est prêt)
           if (audioContextRef.current && audioContextRef.current.state === 'running') {
               const audioCtx = audioContextRef.current;
               const buffer = audioCtx.createBuffer(1, float32Data.length, 48000); // 48kHz mono
               buffer.getChannelData(0).set(float32Data);

               const source = audioCtx.createBufferSource();
               source.buffer = buffer;
               source.connect(audioCtx.destination);

               // Système de queue simple pour éviter les coupures
               const currentTime = audioCtx.currentTime;
               if (nextStartTimeRef.current < currentTime) {
                   nextStartTimeRef.current = currentTime;
               }
               
               source.start(nextStartTimeRef.current);
               // On avance le curseur de temps pour le prochain morceau
               nextStartTimeRef.current += buffer.duration;
           }
       }
     };

     socketRef.current = ws;

     return () => {
       ws.close();
     };
  }, []);

  

  async function startCapture() {
    console.log('Starting audio capture...')
    var stream = null
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      console.log('Audio capture started:', stream)
      
      // Initialisation de l'AudioContext global pour capture ET lecture
      const audioContext = new AudioContext({
        sampleRate: 48000 
      });
      // On sauvegarde la ref pour le onmessage
      audioContextRef.current = audioContext;

      const source = audioContext.createMediaStreamSource(stream);
      await audioContext.audioWorklet.addModule(audioProcessorUrl);
      const processor = new AudioWorkletNode(audioContext, 'audio-processor');
      source.connect(processor);
      //processor.connect(audioContext.destination);
      //setAudioStream(stream)

      // Envoi du message JOIN au serveur C++
      if (socketRef.current && socketRef.current.readyState === WebSocket.OPEN) {
        socketRef.current.send(`JOIN ${inputValue}`);
      } else {
        console.error('WebSocket non connecté');
      }

      // Le processeur envoie des données automatiquement via sa méthode process()
      processor.port.onmessage = (event) => {
        // event.data contient maintenant le Float32Array envoyé par le processeur
        //console.log('Audio data received from processor:', event.data);
        
        // Conversion Float32Array (web audio) -> Int16Array (souvent attendu par les serveurs C++)
        // Les valeurs WebAudio sont entre -1.0 et 1.0
        const float32Data = event.data;
        const int16Data = new Int16Array(float32Data.length);
        for (let i = 0; i < float32Data.length; i++) {
          // Clamp entre -1 et 1 et conversion
          let s = Math.max(-1, Math.min(1, float32Data[i]));
          int16Data[i] = s < 0 ? s * 0x8000 : s * 0x7FFF;
        }

        setAudioStream(int16Data);
        
        // Envoi des données audio au serveur C++
        if (socketRef.current && socketRef.current.readyState === WebSocket.OPEN) {
            // Note: envoyer des données binaires directement est souvent mieux que string
           socketRef.current.send(int16Data); 
        } 
      }

    } catch (err) {
      console.error('Error accessing microphone:', err)
    }
  }

  const handleInputChange = (e) => {
    const value = e.target.value
    // Only allow digits
    if (value === '' || /^\d+$/.test(value)) {
      setInputValue(value)
    }
  }



  const handleConnect = () => {
    if (inputValue) {
      console.log('Connecting to room:', inputValue)
      startCapture()
    }
  }

  const handleKeyDown = (e) => {
    if (e.key === 'Enter') {
      handleConnect()
    }
  }

  return (
    <div className="app">
      {/* Server sidebar */}
      <div className="sidebar">
        <div className="server-icon active">D</div>
        <div className="sidebar-separator" />
        
      </div>

      {/* Channel panel */}
      <div className="channel-panel">
        <div className="channel-header">Droxyd Voice</div>
        <div className="channel-list">
          <div className="channel-category">Salons vocaux</div>
        </div>
        <div className="user-panel">
          <div className="user-avatar">U</div>
          <div className="user-info">
            <span className="user-name">Utilisateur</span>
            <span className="user-status">#0001</span>
          </div>
        </div>
      </div>

      {/* Main content */}
      <div className="main-content">
        <div className="main-header">
          <span className="hash">🔊</span>
          Général
        </div>
        <div className="content-area">
          <div className="input-group">
            <h2>Rejoindre un salon</h2>
            <p>Entre un numéro de salon pour te connecter au chat vocal</p>
            <input
              type="text"
              className="number-input"
              placeholder="Numéro du salon..."
              value={inputValue}
              onChange={handleInputChange}
              onKeyDown={handleKeyDown}
              inputMode="numeric"
            />
            <button className="connect-btn" onClick={handleConnect}>
              Se connecter
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

export default App