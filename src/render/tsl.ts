import * as TSL from 'three/tsl';

// Shader graph code is checked at runtime, so types stay loose here
export const {
  Fn, If, Loop, Discard, float, int, ivec2, vec2, vec3, vec4, mat3, bool, uv, attribute, uniform, uniformArray, varying, texture, texture3D, mix, smoothstep, step, clamp, select,
  positionWorld, positionLocal, positionGeometry, normalWorldGeometry, normalLocal, normalGeometry, cameraPosition, cameraViewMatrix, modelWorldMatrix, faceDirection, screenUV, screenCoordinate,
  dFdx, dFdy, fwidth, cross, dot, normalize, reflect, max, min, pow, exp, log, log2, sqrt, abs, floor, fract, sign, sin, cos, atan, acos, length, instanceIndex, vertexIndex, mod, agxToneMapping, cameraFar, cameraNear, viewZToPerspectiveDepth, outputStruct,
} = TSL as unknown as Record<string, any>;
