from flask import Flask, render_template

app = Flask(__name__)


@app.route('/')
def index():
    return render_template('index.html')


@app.route('/sprint')
def sprint():
    return render_template('sprint.html')


@app.route('/jump')
def jump():
    return render_template('jump.html')


@app.route('/guide')
def guide():
    return render_template('guide.html')


@app.route('/faq')
def faq():
    return render_template('faq.html')


@app.route('/manual')
def manual():
    return render_template('manual.html')


if __name__ == '__main__':
    app.run(debug=True, host='0.0.0.0', port=5001)
