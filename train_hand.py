import base64
import re
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageOps, ImageFilter


def features(image):
    ink = ImageOps.invert(image.convert('L')).point(lambda level: 255 if level > 90 else 0)
    ink = ink.crop(ink.getbbox())
    ratio = min(1.5, ink.width / ink.height)
    grid = np.asarray(ink.resize((14, 16), Image.Resampling.BOX), dtype=float) / 255
    return np.r_[grid.ravel(), [ratio] * 4]


def variants(image):
    for shear in [0, -.15, .15, -.3, .3]:
        tilted = image.transform(image.size, Image.Transform.AFFINE,
                                 (1, shear, -128 * shear, 0, 1, 0), fillcolor=255)
        for size in [0, 5, 11]:
            yield tilted.filter(ImageFilter.MinFilter(size)) if size else tilted


def samples(root):
    for folder in sorted(root.glob('英语-*')):
        for label in sorted(folder.glob('*.txt')):
            if not label.stem.isdecimal():
                continue
            letter = re.search(r'^字符：([A-Za-z])\s*$', label.read_text(encoding='utf-8-sig'), re.M)
            if letter:
                target = ord(letter[1].lower()) - ord('a')
                with Image.open(label.with_suffix('.png')) as picture:
                    yield picture.convert('L'), target, '真人' in folder.name and int(label.stem) % 10 in (0, 9)


def main(root):
    train, test = [], []
    for image, target, holdout in samples(root):
        if holdout:
            test.append((features(image), target))
        else:
            train.extend((features(sample), target) for sample in variants(image))
    assert len(test) == 52 and len(train) == 364 * 15
    inputs, labels = map(np.array, zip(*train))
    random = np.random.default_rng(140)
    weights = [random.normal(0, .08, (228, 96)), np.zeros(96),
               random.normal(0, .12, (96, 26)), np.zeros(26)]
    moment = [np.zeros_like(value) for value in weights]
    velocity = [np.zeros_like(value) for value in weights]
    for epoch in range(48):
        for indices in np.array_split(random.permutation(len(inputs)), 42):
            batch = inputs[indices]
            hidden = np.maximum(0, batch @ weights[0] + weights[1])
            scores = hidden @ weights[2] + weights[3]
            grad = np.exp(scores - scores.max(axis=1, keepdims=True))
            grad /= grad.sum(axis=1, keepdims=True)
            grad[np.arange(len(indices)), labels[indices]] -= 1
            back = (grad @ weights[2].T) * (hidden > 0)
            for index, delta in enumerate([batch.T @ back, back.sum(0), hidden.T @ grad, grad.sum(0)]):
                moment[index] = .9 * moment[index] + .1 * delta
                velocity[index] = .999 * velocity[index] + .001 * delta ** 2
                weights[index] -= .002 * moment[index] / (np.sqrt(velocity[index]) + 1e-7)
    packed = np.concatenate([value.ravel() for value in weights]).astype('<f4')
    data = base64.b64encode(packed.tobytes()).decode('ascii')
    Path('hand-model.js').write_text("const handWeights='" + data + "';\n", encoding='ascii')
    validation, expected = map(np.array, zip(*test))
    hidden = np.maximum(0, validation @ weights[0] + weights[1])
    predicted = (hidden @ weights[2] + weights[3]).argmax(1)
    print('Held-out EMNIST letters:', int((predicted == expected).sum()), '/', len(expected))


if __name__ == '__main__':
    main(Path(sys.argv[1]))
