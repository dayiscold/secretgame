import * as THREE from 'three';

// Keep the office running behind the scare. Render the face to an independent
// depth buffer so its silhouette can dissolve cleanly back into the live view.
export function createScareComposite(renderer){
  const size=new THREE.Vector2(), clear=new THREE.Color();
  const layer=new THREE.WebGLRenderTarget(1,1,{colorSpace:THREE.SRGBColorSpace});
  const scene=new THREE.Scene(), camera=new THREE.Camera();
  let background=null;
  const uniforms={
    mask:{value:layer.texture}, office:{value:null},
    captured:{value:false}, lethal:{value:false},
    opacity:{value:0}, shade:{value:0}, pulse:{value:0}, tick:{value:0},
  };
  const material=new THREE.ShaderMaterial({
    uniforms,depthTest:false,depthWrite:false,transparent:true,premultipliedAlpha:true,
    vertexShader:`
      varying vec2 coord;
      void main(){
        coord=uv;
        gl_Position=vec4(position.xy,0.,1.);
      }`,
    fragmentShader:`
      varying vec2 coord;
      uniform sampler2D mask,office;
      uniform bool captured,lethal;
      uniform float opacity,shade,pulse,tick;
      void main(){
        vec2 delta=coord-.5;
        float radial=dot(delta,delta);
        float line=coord.y-.51-.24*sin(tick*9.);
        float tracking=(1.-smoothstep(.004,.043,abs(line)))*sin(tick*12.)*.018;
        vec2 uv=coord+pulse*(vec2(tracking,.003*sin(tick*21.))-delta*(.036+.22*radial));
        vec4 face=texture2D(mask,uv);
        if(pulse>.001){
          vec2 offset=(delta*.016+vec2(.002,0.))*pulse;
          face.r=texture2D(mask,uv+offset).r;
          face.b=texture2D(mask,uv-offset).b;
        }
        float edge=smoothstep(.03,.46,radial);
        gl_FragColor=vec4(face.rgb*(1.-edge*.56),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        // Blending is in the default framebuffer's display colour space.
        float coverage=clamp(face.a*opacity,0.,1.);
        float dark=lethal?1.:shade*(.46+.54*edge);
        vec3 result=gl_FragColor.rgb*coverage;
        float alpha=coverage+(1.-coverage)*dark;
        if(captured){
          result+=texture2D(office,uv).rgb*(1.-alpha);
          alpha=1.;
        }
        gl_FragColor=vec4(result,alpha);
      }`,
  });
  const quad=new THREE.Mesh(new THREE.PlaneGeometry(2,2),material);
  quad.frustumCulled=false;
  scene.add(quad);
  return function composite(faces,eye,{lethal,opacity,shade,pulse,seconds}){
    renderer.getDrawingBufferSize(size);
    const scale=Math.min(1,1440/Math.max(1,size.x,size.y));
    layer.setSize(Math.max(1,Math.round(size.x*scale)),Math.max(1,Math.round(size.y*scale)));
    const oldTarget=renderer.getRenderTarget(), oldAutoClear=renderer.autoClear;
    const alpha=renderer.getClearAlpha();
    renderer.getClearColor(clear);
    // Sample the previous office colour only during the short distortion.
    // Avoid allocating a second full-size 4K framebuffer on large displays.
    const capture=!lethal && pulse>.001 && size.x*size.y<=2560*1440 && !oldTarget;
    if(capture){
      if(background && (background.image.width!==size.x || background.image.height!==size.y)){
        background.dispose();
        background=null;
      }
      background??=new THREE.FramebufferTexture(size.x,size.y);
      renderer.copyFramebufferToTexture(background);
    }
    uniforms.captured.value=capture;
    uniforms.office.value=capture?background:null;
    uniforms.lethal.value=lethal;
    uniforms.opacity.value=opacity;
    uniforms.shade.value=shade;
    uniforms.pulse.value=pulse;
    uniforms.tick.value=seconds;
    try{
      renderer.setRenderTarget(layer);
      renderer.setClearColor(0,0);
      renderer.autoClear=true;
      renderer.render(faces,eye);
      renderer.setRenderTarget(oldTarget);
      renderer.autoClear=false;
      renderer.render(scene,camera);
    }finally{
      renderer.setRenderTarget(oldTarget);
      renderer.setClearColor(clear,alpha);
      renderer.autoClear=oldAutoClear;
    }
  };
}
