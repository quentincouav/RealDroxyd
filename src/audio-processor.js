class MicProcessor extends AudioWorkletProcessor {
  process(inputs, outputs) {
    const input = inputs[0];
    const output = outputs[0];

    if (input.length > 0) {
      // Pour chaque canal (left/right)
      // On prend juste le premier canal (mono) pour l'envoi
      const inputData = input[0];
      
      // Envoi des données au thread principal
      this.port.postMessage(inputData);

      for (let channel = 0; channel < input.length; channel++) {
        const inputChannel = input[channel];
        const outputChannel = output[channel];
        
        // Copie l'entrée vers la sortie pour entendre le son (monitoring local optionnel)
        if (outputChannel) {
          outputChannel.set(inputChannel);
        }
      }
    }
    return true;
  }
}

registerProcessor('audio-processor', MicProcessor);
