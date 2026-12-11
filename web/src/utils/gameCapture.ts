const vertexSource = `
  attribute vec2 position;
  varying vec2 gameUv;
  void main() {
    gameUv = position * 0.5 + 0.5;
    gl_Position = vec4(position, 0.0, 1.0);
  }
`;

const fragmentSource = `
  precision mediump float;
  uniform sampler2D gameTexture;
  varying vec2 gameUv;
  void main() {
    gl_FragColor = vec4(texture2D(gameTexture, gameUv).rgb, 1.0);
  }
`;

function attachShader(
  gl: WebGLRenderingContext,
  program: WebGLProgram,
  type: number,
  source: string
) {
  const shader = gl.createShader(type);
  if (!shader) throw new Error('Camera shader unavailable');
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  gl.attachShader(program, shader);
  gl.deleteShader(shader);
}

/** Draws the game view (without NUI) into a WebGL canvas, at most maxWidth x maxHeight. */
export function createGameCapture(maxWidth = 1280, maxHeight = 720) {
  const canvas = document.createElement('canvas');
  const width = Math.max(window.innerWidth, 1);
  const height = Math.max(window.innerHeight, 1);
  const scale = Math.min(1, maxWidth / width, maxHeight / height);
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));

  const gl = canvas.getContext('webgl', { alpha: false, preserveDrawingBuffer: true });
  if (!gl) throw new Error('WebGL unavailable');
  const program = gl.createProgram();
  const geometry = gl.createBuffer();
  const gameTexture = gl.createTexture();
  const dispose = () => {
    gl.deleteTexture(gameTexture);
    gl.deleteBuffer(geometry);
    gl.deleteProgram(program);
  };

  try {
    if (!program || !geometry || !gameTexture) throw new Error('Camera renderer unavailable');
    attachShader(gl, program, gl.VERTEX_SHADER, vertexSource);
    attachShader(gl, program, gl.FRAGMENT_SHADER, fragmentSource);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error('Camera shader failed');

    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, geometry);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const position = gl.getAttribLocation(program, 'position');
    gl.enableVertexAttribArray(position);
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);

    gl.bindTexture(gl.TEXTURE_2D, gameTexture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    // FiveM's NUI game-view hook binds the game render texture on this float sequence.
    gl.texParameterf(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameterf(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.MIRRORED_REPEAT);
    gl.texParameterf(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
    gl.texParameterf(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.viewport(0, 0, canvas.width, canvas.height);

    const draw = () => gl.drawArrays(gl.TRIANGLES, 0, 3);
    return { canvas, draw, dispose };
  } catch (error) {
    dispose();
    throw error;
  }
}
