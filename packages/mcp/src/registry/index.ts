import { IShaderRegistry } from "./IshaderRegistry";

export const shadersRegistry: Record<string, IShaderRegistry> = {
    "grain": {
        id: "grain",
        name: "grain",
        description: "adds a film grain shader in real time",
        dependencies: ["@react-three/postprocessing", "postprocessing", "three"],
        properties: {
      amount: { type: 'number', default: 0.05, min: 0.0, max: 0.3, description: "Grain intensity on the screen." },
      speed: { type: 'number', default: 10.0, min: 0.0, max: 30.0, description: "Noise animation speed." }
    },
    code: `
import React, { forwardRef, useMemo } from 'react'
import { Effect } from 'postprocessing'
import { Uniform } from 'three'

const fragmentShader = \`
  uniform float uAmount;
  uniform float uTime;
  void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
    float noise = fract(sin(dot(uv + uTime, vec2(12.9898, 78.233))) * 43758.5453);
    vec3 grainColor = inputColor.rgb + (noise - 0.5) * uAmount;
    outputColor = vec4(grainColor, inputColor.a);
  }
\`

class FilmGrainEffect extends Effect {
  constructor({ amount = 0.05, speed = 10.0 }) {
    super('FilmGrainEffect', fragmentShader, {
      uniforms: new Map([
        ['uAmount', new Uniform(amount)],
        ['uTime', new Uniform(0)]
      ])
    })
    this.speed = speed
  }
  update(renderer, inputBuffer, deltaTime) {
    const uTime = this.uniforms.get('uTime')
    if (uTime) uTime.value += deltaTime * this.speed
  }
}

export const FilmGrain = forwardRef(({ amount, speed }, ref) => {
  const effect = useMemo(() => new FilmGrainEffect({ amount, speed }), [amount, speed])
  return <primitive ref={ref} object={effect} />
})
`
    }
}