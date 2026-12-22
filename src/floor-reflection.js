// Trace the polished floor's reflected view ray against this frame's linear
// scene depth. No second scene, so moving doors and actors stay in sync.
export const floorReflection = `
  uniform vec3 upInView;
  uniform float cameraHeight;
  uniform bool polishFloor;

  vec2 projectView(vec3 p){
    return .5 - .5 * projectionScale * p.xy / p.z;
  }
  float cameraDepth(vec2 uv){
    float z=textureLod(depth,uv,0.).x;
    return 1./(inverseProjection[2].w*(2.*z-1.)+inverseProjection[3].w);
  }

  vec3 reflectedRoom(vec3 p,vec3 base){
    vec3 incoming=normalize(p);
    float elevation=cameraHeight+dot(p,upInView);
    float floorError=abs(elevation-3.6*floor(elevation/3.6+.5));
    float angle=-dot(incoming,upInView);
    if(angle<.065 || floorError>.014 || -p.z>19.)return base;
    vec3 ray=reflect(incoming,upInView);
    float limit=min(13.,3.1/angle);
    float before=.024;
    for(int i=1;i<=21;i++){
      float f=float(i)/21.;
      float after=.024+limit*(.26*f+.74*f*f);
      vec3 q=p+ray*after;
      if(q.z>-.08)break;
      vec2 uv=projectView(q);
      if(any(greaterThan(abs(uv-.5),vec2(.5))))break;
      float gap=-q.z-cameraDepth(uv);
      if(gap>0.){
        // Refine a crossing, rejecting discontinuities where an unrelated
        // foreground object (notably the hand) blocks the screen sample.
        if(gap>after-before+.18)break;
        for(int j=0;j<4;j++){
          float middle=(before+after)*.5;
          vec3 point=p+ray*middle;
          if(-point.z>cameraDepth(projectView(point)))after=middle;
          else before=middle;
        }
        q=p+ray*after;
        uv=projectView(q);
        float error=abs(-q.z-cameraDepth(uv));
        float border=max(abs(uv.x-.5),abs(uv.y-.5));
        float confidence=(1.-smoothstep(.42,.50,border))*(1.-smoothstep(.045,.15,error));
        confidence*=smoothstep(.05,.18,after)*(1.-smoothstep(11.,19.,-p.z));
        // Integrate an increasingly wide cone with distance from the contact.
        float footprint=resolution.y*projectionScale.y*.043*after/max(.6,-q.z);
        float lod=clamp(log2(max(footprint,1.)),.25,5.75);
        vec3 radiance=textureLod(image,uv,lod).rgb;
        float fresnel=.056+.36*pow(1.-angle,4.);
        return mix(base,min(radiance,vec3(1.45)),fresnel*confidence);
      }
      before=after;
    }
    return base;
  }
`;
