"""Build static non-commercial Mongolian audio on a CPU, no API keys."""
import json, wave, traceback, os
from pathlib import Path
os.environ['HF_HUB_DISABLE_XET']='1'
import numpy as np
import torch
from transformers import VitsModel, AutoTokenizer
torch.set_num_threads(2)
torch.manual_seed(42)
root=Path('public/audio')
root.mkdir(exist_ok=True,parents=True)
model_id='nugjii/mms-tts-mon-fixed'
tok=AutoTokenizer.from_pretrained(model_id)
model=VitsModel.from_pretrained(model_id,use_safetensors=True).eval()
rate=model.config.sampling_rate
abc='абвгдеёжзийклмноөпрстуүфхцчшщъыьэюя'
names='аа бэ вэ гэ дэ еэ ёо жэ зэ ии хагас-и ка эл эм эн оо өө пэ эр эс тэ уу үү эф ха цэ чэ ша шча хатуугийн-тэмдэг ыы зөөлний-тэмдэг ээ юү яа'.split()
assert len(abc)==len(names)==35
terms=dict(zip(abc,[w.replace('-',' ') for w in names]))
phrases="""сайн байна уу|сайн уу|баярлалаа|маш их баярлалаа|баяртай|дараа уулзъя|уучлаарай|та сайн байна уу|өглөөний мэнд|өдрийн мэнд|оройн мэнд|сайхан амраарай|би танд хайртай|би ойлголоо|би ойлгосонгүй|та давтаж хэлнэ үү|надад туслаач|надад ус өгөөч|надад тусламж хэрэгтэй|таны нэр хэн бэ|намайг номин гэдэг|би сурагч|би оюутан|танилцсандаа баяртай байна|монгол дохионы хэл|монгол улс|тийм ээ|үгүй ээ|зүгээр ээ|ямар үнэтэй вэ|одоо хэдэн цаг болж байна|та түр хүлээнэ үү|сайхан өдөр байна|би сургуульдаа явна|би гэртээ харина|хаана байна|сайн байна|би мэдэхгүй|би мэднэ|танд баярлалаа|шинэ жилийн мэнд|төрсөн өдрийн мэнд|амжилт хүсье|сайн яваарай|тавтай морил|би чамд хайртай|чи сайн уу|сайхан баярлаарай|туслаарай|сайн байцгаана уу""".split('|')
words='номин ховд говь монгол хэл дохио сургууль ном ус цай сүү талх хоол гэр ажил багш сурагч оюутан найз ээж аав ах эгч дүү хүүхэд эмч эмнэлэг автобус хот улаанбаатар улс өнөөдөр маргааш өчигдөр одоо өглөө өдөр орой шөнө нэг хоёр гурав дөрөв тав зургаа долоо найм ес арав нэр би чи та бид сайн байна уу зөв буруу тийм үгүй хайртай ойлголоо баяр хүргэе өвөл шувуу'.split()
for text in phrases+words: terms[text]=text
terms['муис']='эм у и эс'
def ids(text):
    return tok(text.replace('щ','ш'),return_tensors='pt').input_ids
manifest={'clips':{},'rate':rate,'model':False}
with torch.inference_mode():
    for n,(key,text) in enumerate(terms.items()):
        samples=model(input_ids=ids(text)).waveform[0].numpy()
        peak=np.max(np.abs(samples))
        if not np.isfinite(peak) or peak<1e-5: raise ValueError(key)
        with wave.open(str(root/f'{n}.wav'),'wb') as w:
            w.setparams((1,2,rate,0,'NONE','not compressed'))
            w.writeframes((samples*(29000/peak)).astype('<i2').tobytes())
        manifest['clips'][key]=n
print('WAV clips:',len(terms),flush=True)

# Only ship the large optional graph after dynamic-length smoke tests.
class Reader(torch.nn.Module):
    def __init__(self):
        super().__init__()
        self.voice=model
    def forward(self,x):
        return self.voice(input_ids=x).waveform
try:
    import onnxruntime as ort
    path=Path('speech.onnx')
    torch.onnx.export(Reader().eval(),(ids('сайн байна уу'),),str(path),
        opset_version=17,input_names=['ids'],output_names=['wave'],
        dynamic_axes={'ids':{1:'tokens'},'wave':{1:'samples'}},dynamo=False)
    session=ort.InferenceSession(str(path),providers=['CPUExecutionProvider'])
    table={c:tok.get_vocab()[c] for c in abc+' ' if c in tok.get_vocab()}
    for text in ['ус','өвөл шувуу','өнөөдөр монгол хэлний хичээлтэй']:
        seq=[0]
        for c in text: seq.extend([table[c],0])
        assert ids(text).tolist()==[seq]
        y=session.run(None,{'ids':ids(text).numpy()})[0]
        assert y.size>500 and np.isfinite(y).all() and abs(y).max()>1e-5
    path.replace(root/'speech.onnx')
    manifest.update(model=True,vocab=table)
    print('Dynamic ONNX checks passed')
except Exception:
    traceback.print_exc()
    print('::warning::Dynamic export failed. Publishing pre-generated audio only.')
(root/'index.json').write_text(json.dumps(manifest,ensure_ascii=False),encoding='utf8')
