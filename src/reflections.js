import * as THREE from 'three';
import { usesDirectRendering } from './graphics.js';
import { floorReflection } from './floor-reflection.js';

export function lightProbe(renderer, scene) {
  if(!renderer.extensions.has('EXT_color_buffer_float'))return;
  const width = 256, height = 128;
  const data = new Float32Array(width * height * 4);
  const {smoothstep}=THREE.MathUtils;
  for (let y = 0; y < height; y++) {
    const latitude = (y + .5) / height;
    for (let x = 0; x < width; x++) {
      const longitude = (x + .5) / width;
      const ceiling=smoothstep(latitude,.54,.88);
      const panelU=Math.abs((longitude*4+.16)%1-.5);
      const panelV=Math.abs(latitude-.76);
      const panel=(1-smoothstep(panelU,.10,.15))*(1-smoothstep(panelV,.028,.049));
      const paneU=Math.abs((longitude*18)%1-.5);
      const pane=(1-smoothstep(paneU,.41,.49))*(1-smoothstep(Math.abs(latitude-.52),.06,.107))
        *(1-smoothstep(Math.abs(longitude-.24),.15,.22));
      const light=.038+ceiling*.17+panel*6.2;
      const i = (y * width + x) * 4;
      data[i] = light + pane*.13;
      data[i+1] = light*.99 + pane*.24;
      data[i+2] = light*.92 + pane*.37;
      data[i+3] = 1;
    }
  }
  const source = new THREE.DataTexture(data,width,height,THREE.RGBAFormat,THREE.FloatType);
  source.mapping = THREE.EquirectangularReflectionMapping;
  source.needsUpdate = true;
  const generator = new THREE.PMREMGenerator(renderer);
  const probe = generator.fromEquirectangular(source);
  scene.environment = probe.texture;
  scene.environmentIntensity = .32;
  generator.dispose();
  source.dispose();
}

const screenVertex=`
  varying vec2 uvScreen;
  void main(){
    uvScreen=uv;
    gl_Position=vec4(position.xy,0.,1.);
  }`;

// Isolate highlights in linear HDR, then diffuse their light before tone mapping.
function createBloom(renderer,screen,geometry){
  const targets=Array.from({length:2},()=>new THREE.WebGLRenderTarget(1,1,{
    type:THREE.HalfFloatType,depthBuffer:false,
  }));
  const filter=new THREE.ShaderMaterial({
    depthTest:false,depthWrite:false,
    uniforms:{image:{value:null},stepUV:{value:new THREE.Vector2()},extract:{value:false}},
    vertexShader:screenVertex,
    fragmentShader:`
      varying vec2 uvScreen;
      uniform sampler2D image;
      uniform vec2 stepUV;
      uniform bool extract;
      vec3 highlight(vec2 offset){
        vec3 c=texture2D(image,uvScreen+stepUV*offset).rgb;
        float peak=max(c.r,max(c.g,c.b));
        return c*(smoothstep(.48,1.34,peak)*min(1.,3./max(peak,.001)));
      }
      void main(){
        vec3 sum;
        if(extract){
          sum=(highlight(vec2(-1.,-1.))+highlight(vec2(1.,-1.))+
               highlight(vec2(-1.,1.))+highlight(vec2(1.,1.)))*.25;
        }else{
          sum=texture2D(image,uvScreen).rgb*.227027;
          sum+=(texture2D(image,uvScreen+stepUV*1.384615).rgb+
                texture2D(image,uvScreen-stepUV*1.384615).rgb)*.316216;
          sum+=(texture2D(image,uvScreen+stepUV*3.230769).rgb+
                texture2D(image,uvScreen-stepUV*3.230769).rgb)*.070270;
        }
        gl_FragColor=vec4(sum,1.);
      }`
  });
  const quad=new THREE.Mesh(geometry,filter);
  quad.frustumCulled=false;
  function pass(input,output,x,y,extract=false){
    filter.uniforms.image.value=input.texture;
    filter.uniforms.stepUV.value.set(x/input.width,y/input.height);
    filter.uniforms.extract.value=extract;
    renderer.setRenderTarget(output);
    renderer.render(quad,screen);
  }
  return source=>{
    const width=source?Math.ceil(source.width/4):1;
    const height=source?Math.ceil(source.height/4):1;
    for(const target of targets)target.setSize(width,height);
    if(!source)return null;
    const spread=Math.max(1,height/150);
    pass(source,targets[0],1,1,true);
    pass(targets[0],targets[1],spread,0);
    pass(targets[1],targets[0],0,spread);
    return targets[0].texture;
  };
}

export function createOfficeRenderer(renderer,scene,camera,{polishedFloors=true}={}){
  const torch=camera.children.find(entry=>entry.isSpotLight);
  const hdr=renderer.extensions.has('EXT_color_buffer_float');
  const gl=renderer.getContext();
  const sampleCounts=hdr ? gl.getInternalformatParameter(gl.RENDERBUFFER,gl.RGBA16F,gl.SAMPLES) : null;
  const depthTarget=hdr ? new THREE.WebGLRenderTarget(1,1,{
    type:THREE.HalfFloatType,depthTexture:new THREE.DepthTexture(1,1,THREE.UnsignedIntType),
    samples:sampleCounts?.includes(2)?2:sampleCounts?.includes(4)?4:0,
  }) : null;
  const tapeTarget=new THREE.WebGLRenderTarget(1,1,hdr
    ? {type:THREE.HalfFloatType}
    : {colorSpace:THREE.SRGBColorSpace});
  const size=new THREE.Vector2();
  const post=new THREE.Scene();
  const screen=new THREE.Camera();
  const material=new THREE.ShaderMaterial({
    depthTest:false,depthWrite:false,
    uniforms:{
      image:{value:tapeTarget.texture},
      bloom:{value:null},
      depth:{value:depthTarget?.depthTexture??null},
      inverseProjection:{value:camera.projectionMatrixInverse},
      projectionScale:{value:new THREE.Vector2()},
      upInView:{value:new THREE.Vector3()},
      cameraHeight:{value:0},
      polishFloor:{value:false},
      resolution:{value:size},
      occlusion:{value:0},
      beam:{value:false},
      beamAxis:{value:new THREE.Vector3()},
      tape:{value:false},
      tapeFrame:{value:0},
    },
    vertexShader:screenVertex,
    fragmentShader:`
      varying vec2 uvScreen;
      uniform sampler2D image;
      uniform sampler2D bloom;
      uniform sampler2D depth;
      uniform mat4 inverseProjection;
      uniform vec2 projectionScale;
      uniform vec2 resolution;
      uniform float occlusion;
      uniform bool beam;
      uniform vec3 beamAxis;
      uniform bool tape;
      uniform float tapeFrame;
      ${floorReflection}

      float hash(vec2 p){
        vec3 q=fract(vec3(p.xyx)*.1031);
        q+=dot(q,q.yzx+33.33);
        return fract((q.x+q.y)*q.z);
      }

      float luma(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}

      vec3 viewPoint(vec2 uv,float z){
        vec4 p=inverseProjection*vec4(uv*2.-1.,z*2.-1.,1.);
        return p.xyz/p.w;
      }

      // Integrate light scattered by the air from the near lens up to the
      // visible surface. Logarithmic spacing favours the in-focus foreground.
      float flashlightScatter(vec3 point){
        vec3 ray=normalize(point);
        float limit=min(length(point),11.);
        float sum=0.;
        float previous=.61;
        for(int i=1;i<=7;i++){
          float end=min(limit,.61*exp2(float(i)*.60));
          float lengthStep=max(0.,end-previous);
          vec3 local=ray*(previous+lengthStep*.5)-vec3(.22,-.20,-.61);
          float along=dot(local,beamAxis);
          vec3 lateral=local-beamAxis*along;
          float width=.035+max(along,0.)*.405;
          float radius=dot(lateral,lateral)/(width*width);
          float scatter=1.-smoothstep(.0,1.08,radius);
          sum+=scatter*lengthStep*smoothstep(-.05,.46,along)/(1.+along*along*.45);
          previous=end;
        }
        return sum;
      }

      void main(){
        vec2 uv=uvScreen;
        if(tape){
          float drift=hash(vec2(floor(uv.y*224.),tapeFrame))-.5;
          uv.x+=drift*.55/resolution.x;
        }
        vec3 color=texture2D(image,uv).rgb;
        if(tape){
          // Luminance stays sharp enough for signs. Chroma has a narrower bandwidth.
          float span=max(1.35/resolution.x,.0015);
          vec3 left=texture2D(image,uv-vec2(span,0.)).rgb;
          vec3 right=texture2D(image,uv+vec2(span*.62,0.)).rgb;
          vec3 chroma=mix(left,right,.43);
          float brightness=luma(color);
          color=vec3(brightness)+(color-vec3(brightness))*.56+(chroma-vec3(luma(chroma)))*.21;
          float highlights=smoothstep(.04,.7,brightness);
          color*=mix(vec3(.86,.95,1.04),vec3(1.06,1.01,.92),highlights);
          color+=max((left+right)*.5-vec3(.64),0.)*.065;
        }
        if(occlusion>0.){
          float z=texture2D(depth,uvScreen).r;
          vec3 center=viewPoint(uvScreen,z);
          vec3 dx=dFdx(center),dy=dFdy(center);
          vec3 normal=normalize(cross(dx,dy)+vec3(0.,0.,1e-8));
          if(polishFloor && dot(normal,upInView)>.90)color=reflectedRoom(center,color);
          if(z<.999 && center.z>-24.){
            float ambient=0.;
            float radius=.64;
            vec2 stride=projectionScale*radius/max(-center.z,.35)*.5;
            stride=min(stride,vec2(64.)/resolution);
            // Stagger the samples in a small repeatable pattern rather than
            // drawing identical dark spokes on every visible edge.
            float rotation=1.6*hash(floor(gl_FragCoord.xy));
            const int count=16;
            for(int sampleIndex=0;sampleIndex<count;sampleIndex++){
              float angle=float(sampleIndex)*2.399963+rotation;
              float scale=(float(sampleIndex)+.75)/float(count);
              scale=.034+.966*scale*scale;
              vec2 probe=uvScreen+stride*vec2(cos(angle),sin(angle))*scale;
              float sampleDepth=texture2D(depth,probe).r;
              vec3 delta=viewPoint(probe,sampleDepth)-center;
              float d=length(delta);
              float facing=dot(delta,normal)/max(d,.001);
              float contact=smoothstep(.075,.72,facing)*(1.-smoothstep(.064,radius,d))*smoothstep(.002,.012,d);
              ambient+=contact;
            }
            float continuous=1.-smoothstep(.08,.27,max(length(dx),length(dy)));
            color*=1.-occlusion*continuous*min(ambient*.21,1.);
          }
          if(beam && center.z<-.6){
            color+=vec3(.017,.015,.011)*flashlightScatter(center);
          }
          color+=texture2D(bloom,uvScreen).rgb*.24;
          // Cool skylight in the blacks, neutral white point under a lamp.
          float shadow=1.-smoothstep(.0,.125,luma(color));
          color*=mix(vec3(1.02,1.01,.985),vec3(.88,1.035,1.14),shadow);
          color+=vec3(.00016,.00032,.00039)*shadow;
        }
        gl_FragColor=vec4(color,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        if(tape){
          vec2 pixel=floor(uvScreen*min(vec2(960.,600.),resolution));
          float grain=hash(pixel+vec2(tapeFrame*19.1,tapeFrame*2.7))-.5;
          float scan=sin(uvScreen.y*6.283185*min(240.,resolution.y*.45))*.007;
          float signal=luma(gl_FragColor.rgb);
          float noise=grain*(.023+.015*(1.-signal))+scan;
          gl_FragColor.rgb=clamp(gl_FragColor.rgb*.965+vec3(.013,.015,.017)+noise,0.,1.);
        }
      }`
  });
  const quad=new THREE.Mesh(new THREE.PlaneGeometry(2,2),material);
  const bloom=createBloom(renderer,screen,quad.geometry);
  quad.frustumCulled=false;
  post.add(quad);
  return (quality,tape=false,age=0)=>{
    const withDepth=depthTarget!==null && !usesDirectRendering(quality);
    const target=withDepth ? depthTarget : tape ? tapeTarget : null;
    for(const unused of [depthTarget,tapeTarget]){
      if(unused && unused!==target && (unused.width!==1 || unused.height!==1))unused.setSize(1,1);
    }
    if(!withDepth && material.uniforms.bloom.value)material.uniforms.bloom.value=bloom(null);
    if(!target){
      renderer.render(scene,camera);
      return;
    }
    renderer.getDrawingBufferSize(size);
    const reflect=withDepth && quality==='high' && polishedFloors;
    if(withDepth && depthTarget.texture.generateMipmaps!==reflect){
      depthTarget.dispose();
      depthTarget.texture.generateMipmaps=reflect;
      depthTarget.texture.minFilter=reflect?THREE.LinearMipmapLinearFilter:THREE.LinearFilter;
    }
    material.uniforms.polishFloor.value=reflect;
    if(target.width!==size.x || target.height!==size.y)target.setSize(size.x,size.y);
    if(withDepth)material.uniforms.projectionScale.value.set(camera.projectionMatrix.elements[0],camera.projectionMatrix.elements[5]);
    material.uniforms.image.value=target.texture;
    material.uniforms.occlusion.value=withDepth ? quality==='high'?.52:.43 : 0;
    material.uniforms.beam.value=withDepth && Boolean(torch?.visible);
    if(material.uniforms.beam.value)material.uniforms.beamAxis.value.subVectors(torch.target.position,torch.position).normalize();
    material.uniforms.tape.value=tape;
    material.uniforms.tapeFrame.value=Math.floor(age*12)%1536;
    renderer.setRenderTarget(target);
    renderer.render(scene,camera);
    if(reflect){
      material.uniforms.upInView.value.set(0,1,0).transformDirection(camera.matrixWorldInverse);
      material.uniforms.cameraHeight.value=camera.matrixWorld.elements[13];
    }
    if(withDepth)material.uniforms.bloom.value=bloom(target);
    renderer.setRenderTarget(null);
    renderer.render(post,screen);
  };
}
