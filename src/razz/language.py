class Language:
    name = ""
    file_extensions = []

    def run(self, file_path):
        raise NotImplementedError("run() must be implemented")
    def check_errors(self, file_path):
        raise NotImplementedError("check_errors() must be implemented")